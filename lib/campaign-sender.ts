import { getCloudflareContext } from '@opennextjs/cloudflare'
import { tenantTimeOf, tenantDateOf, startOfTenantDay, endOfTenantDay } from '@/lib/date-range'
import { toTenantAppSettings, type TenantAppSettings } from '@/lib/tenant-settings'
import { sendWhatsAppPreferTemplate } from '@/lib/whatsapp'
import { sendEmail } from '@/lib/email'
import {
  buildCampaignEmail,
  campaignTemplateVars,
  createUnsubscribeToken,
  publicAssetUrl,
  renderCampaignSubject,
  renderWhatsAppFallback,
  unsubscribeUrl,
} from '@/lib/campaigns'
import { renderTemplate } from '@/lib/settings'
import { channelRecipient } from '@/lib/segments'
import type { Campaign, CampaignCreative, Guest, Tenant } from '@/types'

export function getD1(): any {
  return (getCloudflareContext().env as any).DB
}

/** Today's start/end instants in IST for daily cap counting. */
export function istDayBounds(now: number | Date = Date.now()): { startIso: string; endIso: string; date: string } {
  const date = tenantDateOf(now)
  return { date, startIso: startOfTenantDay(date), endIso: new Date(new Date(endOfTenantDay(date)).getTime() + 1).toISOString() }
}

export function isInsideSendWindow(now: number | Date, settings: TenantAppSettings): boolean {
  const hour = Number(tenantTimeOf(now).slice(0, 2))
  const start = settings.campaign_window_start
  const end = settings.campaign_window_end
  if (!Number.isFinite(start) || !Number.isFinite(end)) return hour >= 9 && hour < 20
  return hour >= start && hour < end
}

export async function countSentInRange(
  db: any,
  tenantId: string,
  opts: { campaignId?: string; startIso: string; endIso: string }
): Promise<number> {
  const sql = opts.campaignId
    ? `SELECT COUNT(*) AS n FROM campaign_recipients
       WHERE tenant_id = ? AND campaign_id = ? AND sent_at IS NOT NULL AND sent_at >= ? AND sent_at < ?`
    : `SELECT COUNT(*) AS n FROM campaign_recipients
       WHERE tenant_id = ? AND sent_at IS NOT NULL AND sent_at >= ? AND sent_at < ?`
  const binds = opts.campaignId
    ? [tenantId, opts.campaignId, opts.startIso, opts.endIso]
    : [tenantId, opts.startIso, opts.endIso]
  const row = await db.prepare(sql).bind(...binds).first()
  return Number(row?.n ?? 0)
}

export function effectiveDailyCap(campaign: Pick<Campaign, 'daily_cap'>, settings: TenantAppSettings): number {
  const campaignCap = Number(campaign.daily_cap) || 30
  const tenantCap = Number(settings.campaign_daily_cap) || 30
  return Math.max(1, Math.min(campaignCap, tenantCap))
}

type ProcessResult = {
  tenantId: string
  skipped?: string
  sent: number
  failed: number
  optedOut: number
  campaignsTouched: string[]
}

/**
 * Process up to the daily cap of queued recipients for one tenant.
 * Runs from the every-15-minute cron. Never sends outside the send window.
 */
export async function processCampaignsForTenant(db: any, tenantId: string, nowMs: number = Date.now()): Promise<ProcessResult> {
  const result: ProcessResult = { tenantId, sent: 0, failed: 0, optedOut: 0, campaignsTouched: [] }
  const nowIso = new Date(nowMs).toISOString()

  const tenant = await db.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first()
  if (!tenant) return { ...result, skipped: 'no_tenant' }

  const settingRows = await db
    .prepare('SELECT key, value FROM tenant_settings WHERE tenant_id = ?')
    .bind(tenantId)
    .all()
  const settings = toTenantAppSettings(settingRows.results ?? [])

  if (!isInsideSendWindow(nowMs, settings)) return { ...result, skipped: 'outside_window' }

  const dueCampaigns = await db
    .prepare(
      `SELECT * FROM campaigns
       WHERE tenant_id = ? AND status IN ('scheduled', 'sending')
         AND (scheduled_at IS NULL OR scheduled_at = '' OR scheduled_at <= ?)
       ORDER BY COALESCE(scheduled_at, created_at) ASC`
    )
    .bind(tenantId, nowIso)
    .all()

  const campaigns = (dueCampaigns.results ?? []) as Campaign[]
  if (campaigns.length === 0) return { ...result, skipped: 'no_campaigns' }

  const day = istDayBounds(nowMs)
  const tenantSentToday = await countSentInRange(db, tenantId, { startIso: day.startIso, endIso: day.endIso })
  let tenantRemaining = Math.max(0, (Number(settings.campaign_daily_cap) || 30) - tenantSentToday)

  for (const campaign of campaigns) {
    const wasScheduled = campaign.status === 'scheduled'
    if (wasScheduled) {
      await db
        .prepare(`UPDATE campaigns SET status = 'sending', started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .bind(nowIso, nowIso, campaign.id, tenantId)
        .run()
    }
    result.campaignsTouched.push(campaign.id)
    if (tenantRemaining <= 0) continue

    const cap = effectiveDailyCap(campaign, settings)
    const campaignSentToday = await countSentInRange(db, tenantId, {
      campaignId: campaign.id,
      startIso: day.startIso,
      endIso: day.endIso,
    })
    const campaignRemaining = Math.max(0, cap - campaignSentToday)
    const take = Math.min(tenantRemaining, campaignRemaining)
    if (take <= 0) continue

    const creative = campaign.creative_id
      ? ((await db
          .prepare('SELECT * FROM campaign_creatives WHERE id = ? AND tenant_id = ?')
          .bind(campaign.creative_id, tenantId)
          .first()) as CampaignCreative | null)
      : null

    const recipientsRes = await db
      .prepare(
        `SELECT r.id AS recipient_id, r.campaign_id, r.guest_id, r.channel_address,
                g.name AS guest_name, g.phone AS guest_phone, g.email AS guest_email,
                g.whatsapp_opt_in, g.email_opt_in, g.unsubscribed_at, g.created_at AS guest_created_at
         FROM campaign_recipients r
         JOIN guests g ON g.id = r.guest_id AND g.tenant_id = r.tenant_id
         WHERE r.campaign_id = ? AND r.tenant_id = ? AND r.status = 'queued'
         ORDER BY r.queued_at ASC
         LIMIT ?`
      )
      .bind(campaign.id, tenantId, take)
      .all()

    for (const row of recipientsRes.results ?? []) {
      const guest = {
        id: row.guest_id,
        name: row.guest_name,
        phone: row.guest_phone,
        email: row.guest_email,
        whatsapp_opt_in: !!row.whatsapp_opt_in,
        email_opt_in: !!row.email_opt_in,
        unsubscribed_at: row.unsubscribed_at,
      } as Guest
      const recipient = channelRecipient(guest, campaign.channel)
      if (!recipient.ok) {
        await db
          .prepare(`UPDATE campaign_recipients SET status = 'opted_out', error_reason = ? WHERE id = ? AND tenant_id = ?`)
          .bind(recipient.reason, row.recipient_id, tenantId)
          .run()
        result.optedOut++
        continue
      }

      const tenantRef = tenant as Tenant
      const vars = campaignTemplateVars(guest, tenantRef)
      let sendResult: { ok: true; id?: string | null } | { ok: false; error: string }

      if (campaign.channel === 'whatsapp') {
        const templateName = creative?.wa_template_name?.trim() || settings.wa_template_campaign_default?.trim()
        const fallbackText = renderWhatsAppFallback(creative, guest, tenantRef)
        const headerImageUrl = publicAssetUrl(creative?.media_r2_key, settings.app_url || process.env.NEXT_PUBLIC_APP_URL)
        const r = await sendWhatsAppPreferTemplate({
          to: recipient.address,
          templateName,
          languageCode: settings.whatsapp_language_code || 'en',
          bodyParams: [vars.name, vars.tenant_name, renderTemplate(creative?.body_template || '', vars) || 'offer'],
          headerImageUrl,
          fallbackText,
        })
        sendResult = r.ok ? { ok: true, id: r.messageId } : { ok: false, error: r.error }
      } else {
        const token = await createUnsubscribeToken(guest.id, tenantId)
        const unsubLink = unsubscribeUrl(token, settings.app_url || process.env.NEXT_PUBLIC_APP_URL)
        const { html, text } = buildCampaignEmail({
          creative,
          guest,
          tenant: tenantRef,
          unsubscribeLink: unsubLink,
          appUrl: settings.app_url || process.env.NEXT_PUBLIC_APP_URL,
        })
        const subject = renderCampaignSubject(creative, guest, tenantRef)
        const senderEmail = settings.sender_email?.trim()
        const from = senderEmail
          ? `${settings.sender_name?.trim() || tenantRef.name} <${senderEmail}>`
          : undefined
        const r = await sendEmail({ to: [recipient.address], subject, html, text, from, replyTo: senderEmail || undefined })
        sendResult = r.ok ? { ok: true, id: r.id } : { ok: false, error: r.error }
      }

      if (sendResult.ok) {
        await db
          .prepare(
            `UPDATE campaign_recipients
             SET status = 'sent', provider_message_id = ?, sent_at = ?, error_reason = NULL
             WHERE id = ? AND tenant_id = ?`
          )
          .bind(sendResult.id ?? null, nowIso, row.recipient_id, tenantId)
          .run()
        result.sent++
        tenantRemaining--
      } else {
        await db
          .prepare(`UPDATE campaign_recipients SET status = 'failed', error_reason = ? WHERE id = ? AND tenant_id = ?`)
          .bind(String(sendResult.error).slice(0, 500), row.recipient_id, tenantId)
          .run()
        result.failed++
      }
    }
  }

  // Complete campaigns whose queue is now empty.
  for (const campaignId of result.campaignsTouched) {
    const remaining = await db
      .prepare(`SELECT COUNT(*) AS n FROM campaign_recipients WHERE campaign_id = ? AND tenant_id = ? AND status = 'queued'`)
      .bind(campaignId, tenantId)
      .first()
    if (Number(remaining?.n ?? 0) === 0) {
      await db
        .prepare(`UPDATE campaigns SET status = 'completed', updated_at = ? WHERE id = ? AND tenant_id = ? AND status IN ('sending', 'scheduled')`)
        .bind(nowIso, campaignId, tenantId)
        .run()
    }
  }

  return result
}
