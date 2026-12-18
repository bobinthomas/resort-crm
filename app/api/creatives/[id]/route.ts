import { NextResponse } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { publicAssetUrl } from '@/lib/campaigns'

const CHANNELS = ['whatsapp', 'email', 'both']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  if (body.channel !== undefined && !CHANNELS.includes(String(body.channel))) {
    return NextResponse.json({ error: 'Invalid channel' }, { status: 400 })
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of ['title', 'season_tag', 'channel', 'body_template', 'subject_template', 'wa_template_name'] as const) {
    if (key in body) patch[key] = body[key] === null ? null : String(body[key] ?? '').trim() || null
  }
  if (typeof patch.title === 'string' && !patch.title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })

  const { data, error } = await supabase
    .from('campaign_creatives')
    .update(patch)
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ creative: { ...data, media_url: data.media_r2_key ? `/api/assets/${data.media_r2_key}` : null, media_public_url: publicAssetUrl(data.media_r2_key) } })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: row } = await supabase
    .from('campaign_creatives')
    .select('id, media_r2_key')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (row.media_r2_key) {
    try {
      await getCloudflareContext().env.ASSETS_BUCKET.delete(row.media_r2_key)
    } catch {}
  }
  const { error } = await supabase.from('campaign_creatives').delete().eq('id', id).eq('tenant_id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
