import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantRole } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'
import { countSentInRange, effectiveDailyCap, istDayBounds } from '@/lib/campaign-sender'
import { getTenantAppSettings } from '@/lib/tenant-settings'
import { channelRecipient } from '@/lib/segments'
import type { CampaignCreative, Guest } from '@/types'

/**
 * POST /api/campaigns/[id]/send
 * Validates consent and channel readiness, checks the daily cap, and moves the
 * campaign into the queue. The every-15-minute cron drains up to the cap
 * (default 30/day per tenant across both channels) inside the send window.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const db = getD1()
  const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).first()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
  if (campaign.status === 'completed') return NextResponse.json({ error: 'This campaign is already complete' }, { status: 409 })
  if (campaign.status === 'sending') return NextResponse.json({ error: 'This campaign is already sending' }, { status: 409 })

  const settings = await getTenantAppSettings(supabase, auth.tenantId)

  // Creative / template readiness.
  if (!campaign.creative_id) {
    return NextResponse.json({ error: 'Pick a creative from the library before sending' }, { status: 422 })
  }
  const creative = (await db
    .prepare('SELECT * FROM campaign_creatives WHERE id = ? AND tenant_id = ?')
    .bind(campaign.creative_id, auth.tenantId)
    .first()) as CampaignCreative | null
  if (!creative) return NextResponse.json({ error: 'Creative not found' }, { status: 422 })

  if (campaign.channel === 'whatsapp') {
    const templateName = creative.wa_template_name?.trim() || settings.wa_template_campaign_default?.trim()
    if (!templateName) {
      return NextResponse.json(
        { error: 'Add an approved WhatsApp template name on the creative (or the default in Settings → WhatsApp) before sending' },
        { status: 422 }
      )
    }
  } else {
    if (!creative.body_template?.trim() || !creative.subject_template?.trim()) {
      return NextResponse.json({ error: 'The email creative needs a subject and a body template' }, { status: 422 })
    }
  }

  // Re-validate consent for every queued recipient at send time.
  const queuedRes = await db
    .prepare(
      `SELECT r.id, r.guest_id, r.channel_address,
              g.name, g.phone, g.email, g.whatsapp_opt_in, g.email_opt_in, g.unsubscribed_at
       FROM campaign_recipients r
       JOIN guests g ON g.id = r.guest_id AND g.tenant_id = r.tenant_id
       WHERE r.campaign_id = ? AND r.tenant_id = ? AND r.status = 'queued'`
    )
    .bind(id, auth.tenantId)
    .all()

  const nowIso = new Date().toISOString()
  let ready = 0
  for (const row of queuedRes.results ?? []) {
    const guest = {
      id: row.guest_id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      whatsapp_opt_in: !!row.whatsapp_opt_in,
      email_opt_in: !!row.email_opt_in,
      unsubscribed_at: row.unsubscribed_at,
    } as Guest
    const target = channelRecipient(guest, campaign.channel)
    if (!target.ok) {
      await db
        .prepare(`UPDATE campaign_recipients SET status = 'opted_out', error_reason = ? WHERE id = ? AND tenant_id = ?`)
        .bind(target.reason, row.id, auth.tenantId)
        .run()
      continue
    }
    if (target.address !== row.channel_address) {
      await db
        .prepare('UPDATE campaign_recipients SET channel_address = ? WHERE id = ? AND tenant_id = ?')
        .bind(target.address, row.id, auth.tenantId)
        .run()
    }
    ready++
  }

  if (ready === 0) {
    return NextResponse.json({ error: 'No consented recipients are left to send to' }, { status: 422 })
  }

  const nowMs = Date.now()
  const isFuture = campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > nowMs
  const nextStatus = isFuture ? 'scheduled' : 'sending'

  await db
    .prepare('UPDATE campaigns SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?')
    .bind(nextStatus, nowIso, id, auth.tenantId)
    .run()

  const day = istDayBounds(nowMs)
  const sentTodayTenant = await countSentInRange(db, auth.tenantId, { startIso: day.startIso, endIso: day.endIso })
  const sentTodayCampaign = await countSentInRange(db, auth.tenantId, { campaignId: id, startIso: day.startIso, endIso: day.endIso })
  const cap = effectiveDailyCap(campaign, settings)
  const tenantRemaining = Math.max(0, settings.campaign_daily_cap - sentTodayTenant)
  const campaignRemaining = Math.max(0, cap - sentTodayCampaign)

  return NextResponse.json({
    ok: true,
    status: nextStatus,
    queued: ready,
    sent_today_tenant: sentTodayTenant,
    sent_today_campaign: sentTodayCampaign,
    daily_cap: cap,
    tenant_daily_cap: settings.campaign_daily_cap,
    remaining_today: Math.min(tenantRemaining, campaignRemaining),
    send_window: { start: settings.campaign_window_start, end: settings.campaign_window_end, timezone: 'Asia/Kolkata' },
  })
}
