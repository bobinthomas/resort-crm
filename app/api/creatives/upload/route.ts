import { NextResponse } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { publicAssetUrl } from '@/lib/campaigns'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const CHANNELS = ['whatsapp', 'email', 'both']

/**
 * POST /api/creatives/upload (multipart/form-data)
 * Fields: file (poster/image), title, season_tag, channel, subject_template,
 * body_template, wa_template_name. Stores the file in R2 under
 * creatives/{tenantId}/ and returns a public URL usable as Meta's WhatsApp
 * header image and as the email embed.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: 'Missing file' }, { status: 400 })
  }
  const ext = ALLOWED_TYPES[file.type]
  if (!ext) return NextResponse.json({ error: 'Image must be PNG, JPEG, WebP or GIF' }, { status: 422 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Image must be under 5MB' }, { status: 422 })

  const title = String(formData?.get('title') ?? '').trim()
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  const channel = String(formData?.get('channel') ?? 'both')
  if (!CHANNELS.includes(channel)) return NextResponse.json({ error: 'Invalid channel' }, { status: 400 })

  const key = `creatives/${auth.tenantId}/${crypto.randomUUID()}.${ext}`
  const buffer = await file.arrayBuffer()
  await getCloudflareContext().env.ASSETS_BUCKET.put(key, buffer, {
    httpMetadata: { contentType: file.type },
  })

  const { data, error } = await supabase
    .from('campaign_creatives')
    .insert({
      tenant_id: auth.tenantId,
      title,
      season_tag: String(formData?.get('season_tag') ?? '').trim() || null,
      channel,
      media_r2_key: key,
      body_template: String(formData?.get('body_template') ?? '').trim() || null,
      subject_template: String(formData?.get('subject_template') ?? '').trim() || null,
      wa_template_name: String(formData?.get('wa_template_name') ?? '').trim() || null,
    })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(
    {
      creative: {
        ...data,
        media_url: `/api/assets/${key}`,
        media_public_url: publicAssetUrl(key),
      },
    },
    { status: 201 }
  )
}
