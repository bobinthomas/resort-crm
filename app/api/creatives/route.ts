import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { publicAssetUrl } from '@/lib/campaigns'

const CHANNELS = ['whatsapp', 'email', 'both']

function withMediaUrl(row: any) {
  return { ...row, media_url: row.media_r2_key ? `/api/assets/${row.media_r2_key}` : null, media_public_url: publicAssetUrl(row.media_r2_key) }
}

export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data, error } = await supabase
    .from('campaign_creatives')
    .select('*')
    .eq('tenant_id', auth.tenantId)
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ creatives: (data ?? []).map(withMediaUrl) })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const title = String(body?.title ?? '').trim()
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  const channel = String(body?.channel ?? 'both')
  if (!CHANNELS.includes(channel)) return NextResponse.json({ error: 'Invalid channel' }, { status: 400 })

  const { data, error } = await supabase
    .from('campaign_creatives')
    .insert({
      tenant_id: auth.tenantId,
      title,
      season_tag: body?.season_tag ? String(body.season_tag).trim() : null,
      channel,
      body_template: body?.body_template ? String(body.body_template) : null,
      subject_template: body?.subject_template ? String(body.subject_template) : null,
      wa_template_name: body?.wa_template_name ? String(body.wa_template_name).trim() : null,
    })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ creative: withMediaUrl(data) }, { status: 201 })
}
