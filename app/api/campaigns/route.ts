import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantRole } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'
import { channelRecipient, filterSegmentGuests, loadSegmentGuests, normalizeSegmentFilter } from '@/lib/segments'
import type { CampaignChannel } from '@/types'
import type { SegmentGuest } from '@/lib/segments'
import { statsFromRecipients, type CampaignStats } from '@/lib/campaign-stats'

/** GET /api/campaigns — campaigns for the tenant with funnel counts. */
export async function GET() {
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const db = getD1()
  const [campaignRes, recipientRes, creativeRes, segmentRes] = await Promise.all([
    db.prepare('SELECT * FROM campaigns WHERE tenant_id = ? ORDER BY created_at DESC').bind(auth.tenantId).all(),
    db
      .prepare(
        `SELECT campaign_id, status, sent_at, delivered_at, opened_at, clicked_at, replied_at, followup_enquiry_id
         FROM campaign_recipients WHERE tenant_id = ?`
      )
      .bind(auth.tenantId)
      .all(),
    db.prepare('SELECT id, title, season_tag, channel FROM campaign_creatives WHERE tenant_id = ?').bind(auth.tenantId).all(),
    db.prepare('SELECT id, name FROM saved_segments WHERE tenant_id = ?').bind(auth.tenantId).all(),
  ])

  const byCampaign = new Map<string, any[]>()
  for (const r of recipientRes.results ?? []) {
    const list = byCampaign.get(r.campaign_id) ?? []
    list.push(r)
    byCampaign.set(r.campaign_id, list)
  }
  const creatives = new Map<string, any>((creativeRes.results ?? []).map((c: any) => [String(c.id), c]))
  const segments = new Map<string, string>((segmentRes.results ?? []).map((s: any) => [String(s.id), String(s.name)]))

  const campaigns = (campaignRes.results ?? []).map((c: any) => ({
    ...c,
    creative_title: c.creative_id ? creatives.get(c.creative_id)?.title ?? null : null,
    segment_name: c.segment_id ? segments.get(c.segment_id) ?? null : null,
    stats: statsFromRecipients(byCampaign.get(c.id) ?? []),
  }))

  return NextResponse.json({ campaigns })
}

/**
 * POST /api/campaigns — create a draft campaign from a saved segment or an
 * explicit guest_id list. Recipients are queued here; blocked guests (no
 * opt-in / unsubscribed) are recorded as opted_out so they are never sent to
 * and are visible in the report.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const body: any = await request.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const channel = String(body?.channel ?? '') as CampaignChannel
  if (!name) return NextResponse.json({ error: 'Campaign name is required' }, { status: 400 })
  if (channel !== 'whatsapp' && channel !== 'email') {
    return NextResponse.json({ error: 'Channel must be whatsapp or email' }, { status: 400 })
  }

  let creativeId: string | null = body?.creative_id ? String(body.creative_id) : null
  if (creativeId) {
    const { data: creative } = await supabase
      .from('campaign_creatives')
      .select('id')
      .eq('id', creativeId)
      .eq('tenant_id', auth.tenantId)
      .maybeSingle()
    if (!creative) return NextResponse.json({ error: 'Creative not found' }, { status: 422 })
  }

  let segmentId: string | null = body?.segment_id ? String(body.segment_id) : null
  let audience: SegmentGuest[] = []

  const db = getD1()
  const guestIds: string[] = Array.isArray(body?.guest_ids)
    ? [...new Set<string>(body.guest_ids.map((g: unknown) => String(g)).filter(Boolean))]
    : []

  if (guestIds.length > 0) {
    const all = await loadSegmentGuests(db, auth.tenantId)
    const wanted = new Set(guestIds)
    audience = all.filter((g) => wanted.has(g.id))
  } else if (segmentId) {
    const { data: seg } = await supabase
      .from('saved_segments')
      .select('*')
      .eq('id', segmentId)
      .eq('tenant_id', auth.tenantId)
      .maybeSingle()
    if (!seg) return NextResponse.json({ error: 'Segment not found' }, { status: 422 })
    const filter = normalizeSegmentFilter(seg.filter_json)
    audience = filterSegmentGuests(await loadSegmentGuests(db, auth.tenantId), filter)
  } else {
    return NextResponse.json({ error: 'Choose a segment or guest list' }, { status: 400 })
  }

  if (audience.length === 0) {
    return NextResponse.json({ error: 'No guests match this audience' }, { status: 400 })
  }

  let dailyCap = 30
  if (body?.daily_cap !== undefined) {
    const n = Number(body.daily_cap)
    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return NextResponse.json({ error: 'daily_cap must be a whole number from 1 to 500' }, { status: 400 })
    }
    dailyCap = n
  }
  let scheduledAt: string | null = null
  if (body?.scheduled_at) {
    const t = new Date(body.scheduled_at)
    if (Number.isNaN(t.getTime())) return NextResponse.json({ error: 'Invalid scheduled_at' }, { status: 400 })
    scheduledAt = t.toISOString()
  }

  const { data: campaign, error } = await supabase
    .from('campaigns')
    .insert({
      tenant_id: auth.tenantId,
      name,
      channel,
      segment_id: segmentId,
      creative_id: creativeId,
      status: 'draft',
      daily_cap: dailyCap,
      scheduled_at: scheduledAt,
      created_by: auth.user.id,
    })
    .select('*')
    .single()
  if (error || !campaign) return NextResponse.json({ error: error?.message || 'Could not create campaign' }, { status: 500 })

  const nowIso = new Date().toISOString()
  let queued = 0
  let blocked = 0
  const recipientRows = audience.map((guest) => {
    const target = channelRecipient(guest, channel)
    if (target.ok) {
      queued++
      return {
        tenant_id: auth.tenantId,
        campaign_id: campaign.id,
        guest_id: guest.id,
        channel_address: target.address,
        status: 'queued',
        queued_at: nowIso,
      }
    }
    blocked++
    return {
      tenant_id: auth.tenantId,
      campaign_id: campaign.id,
      guest_id: guest.id,
      channel_address: channel === 'email' ? guest.email || guest.phone || '—' : guest.phone || guest.email || '—',
      status: 'opted_out',
      error_reason: target.reason,
      queued_at: nowIso,
    }
  })

  // Insert in chunks to keep statements small.
  for (let i = 0; i < recipientRows.length; i += 50) {
    const chunk = recipientRows.slice(i, i + 50)
    const { error: insErr } = await supabase.from('campaign_recipients').insert(chunk)
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 })
  }

  return NextResponse.json({ campaign, queued, blocked, total: audience.length }, { status: 201 })
}
