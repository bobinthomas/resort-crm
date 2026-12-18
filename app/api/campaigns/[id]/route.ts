import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantRole } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'
import { statsFromRecipients } from '@/lib/campaign-stats'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const db = getD1()
  const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).first()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })

  const [recipientRes, creative, segment] = await Promise.all([
    db
      .prepare(
        `SELECT r.*, g.name AS guest_name, g.phone AS guest_phone, g.email AS guest_email
         FROM campaign_recipients r
         LEFT JOIN guests g ON g.id = r.guest_id AND g.tenant_id = r.tenant_id
         WHERE r.campaign_id = ? AND r.tenant_id = ?
         ORDER BY r.queued_at ASC`
      )
      .bind(id, auth.tenantId)
      .all(),
    campaign.creative_id
      ? db
          .prepare('SELECT * FROM campaign_creatives WHERE id = ? AND tenant_id = ?')
          .bind(campaign.creative_id, auth.tenantId)
          .first()
      : Promise.resolve(null),
    campaign.segment_id
      ? db.prepare('SELECT id, name, filter_json FROM saved_segments WHERE id = ? AND tenant_id = ?').bind(campaign.segment_id, auth.tenantId).first()
      : Promise.resolve(null),
  ])

  const recipients = recipientRes.results ?? []
  return NextResponse.json({
    campaign,
    creative: creative ?? null,
    segment: segment ?? null,
    recipients,
    stats: statsFromRecipients(recipients),
  })
}

/** PATCH /api/campaigns/[id] — edit a draft / paused / scheduled campaign. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const { data: campaign } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
  if (campaign.status === 'completed' || campaign.status === 'sending') {
    return NextResponse.json({ error: 'Only draft, scheduled or paused campaigns can be edited' }, { status: 409 })
  }

  const body = await request.json().catch(() => null)
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body?.name !== undefined) {
    const name = String(body.name).trim()
    if (!name) return NextResponse.json({ error: 'Campaign name is required' }, { status: 400 })
    patch.name = name
  }
  if (body?.creative_id !== undefined) {
    if (body.creative_id) {
      const { data: creative } = await supabase
        .from('campaign_creatives')
        .select('id')
        .eq('id', String(body.creative_id))
        .eq('tenant_id', auth.tenantId)
        .maybeSingle()
      if (!creative) return NextResponse.json({ error: 'Creative not found' }, { status: 422 })
      patch.creative_id = String(body.creative_id)
    } else {
      patch.creative_id = null
    }
  }
  if (body?.daily_cap !== undefined) {
    const n = Number(body.daily_cap)
    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return NextResponse.json({ error: 'daily_cap must be a whole number from 1 to 500' }, { status: 400 })
    }
    patch.daily_cap = n
  }
  if (body?.scheduled_at !== undefined) {
    if (body.scheduled_at) {
      const t = new Date(body.scheduled_at)
      if (Number.isNaN(t.getTime())) return NextResponse.json({ error: 'Invalid scheduled_at' }, { status: 400 })
      patch.scheduled_at = t.toISOString()
    } else {
      patch.scheduled_at = null
    }
  }

  const { data, error } = await supabase
    .from('campaigns')
    .update(patch)
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ campaign: data })
}

/** DELETE /api/campaigns/[id] — only drafts can be deleted. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const { data: campaign } = await supabase
    .from('campaigns')
    .select('id, status')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
  if (campaign.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft campaigns can be deleted' }, { status: 409 })
  }

  await getD1().prepare('DELETE FROM campaign_recipients WHERE campaign_id = ? AND tenant_id = ?').bind(id, auth.tenantId).run()
  const { error } = await supabase.from('campaigns').delete().eq('id', id).eq('tenant_id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
