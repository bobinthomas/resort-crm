import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseWhatsAppWebhook } from '@/lib/whatsapp-webhook'
import { upsertEnquiryFromWhatsAppMessage } from '@/lib/whatsapp-inbound'
import { normalizePhoneForStorage, phoneKey } from '@/lib/guest-match'
import { followUpDueAfterCallMade } from '@/lib/follow-up-schedule'
import { getD1 } from '@/lib/guest-tags'

export const dynamic = 'force-dynamic'

/**
 * WhatsApp Business (Meta Cloud API) webhook.
 * GET  — verification handshake.
 * POST — delivery/read/failed status updates for campaign_recipients, STOP
 *        opt-out handling, campaign replies (creates an enquiry + follow-up
 *        assigned to sales), and general inbound messages (enquiry upsert).
 */

const STOP_RE = /^(stop|unsubscribe|opt\s?out|remove|stop all|dont message|don't message)\b/i

function getTenantId(): string | undefined {
  return process.env.WHATSAPP_DEFAULT_TENANT_ID
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 })
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const tenantId = getTenantId()
  if (!tenantId) {
    console.error('[WhatsApp webhook] Set WHATSAPP_DEFAULT_TENANT_ID')
    return NextResponse.json({ status: 'ok', skipped: 'no_tenant' })
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch (e) {
    console.error('[WhatsApp webhook] Admin client:', e)
    return NextResponse.json({ status: 'ok', skipped: 'no_admin' })
  }

  const parsed = parseWhatsAppWebhook(body)
  const db = getD1()
  const nowIso = new Date().toISOString()

  // ── 1. Delivery / read / failed status updates ───────────────────────────
  const statusResults: { messageId: string; status: string; updated: boolean }[] = []
  for (const st of parsed.statuses) {
    let updated = false
    if (st.status === 'delivered') {
      const r = await db
        .prepare(
          `UPDATE campaign_recipients
           SET status = CASE WHEN status = 'read' THEN 'read' ELSE 'delivered' END,
               delivered_at = COALESCE(delivered_at, ?)
           WHERE tenant_id = ? AND provider_message_id = ?`
        )
        .bind(nowIso, tenantId, st.messageId)
        .run()
      updated = (r.meta?.changes ?? 0) > 0
    } else if (st.status === 'read') {
      const r = await db
        .prepare(
          `UPDATE campaign_recipients
           SET status = 'read', delivered_at = COALESCE(delivered_at, ?)
           WHERE tenant_id = ? AND provider_message_id = ?`
        )
        .bind(nowIso, tenantId, st.messageId)
        .run()
      updated = (r.meta?.changes ?? 0) > 0
    } else if (st.status === 'failed') {
      const r = await db
        .prepare(
          `UPDATE campaign_recipients
           SET status = 'failed', error_reason = COALESCE(?, error_reason)
           WHERE tenant_id = ? AND provider_message_id = ?`
        )
        .bind(st.error || 'WhatsApp delivery failed', tenantId, st.messageId)
        .run()
      updated = (r.meta?.changes ?? 0) > 0
    }
    statusResults.push({ messageId: st.messageId, status: st.status, updated })
  }

  // ── 2. Inbound messages ───────────────────────────────────────────────────
  const messageResults: { messageId: string; action: string; enquiryId?: string }[] = []

  for (const m of parsed.messages) {
    try {
      const text = (m.text || '').trim()
      const phone = normalizePhoneForStorage(m.from) || m.from
      const key = phoneKey(phone)

      // Find the guest by phone within this tenant.
      const { results: guestRows } = await db
        .prepare('SELECT id, name, phone, email FROM guests WHERE tenant_id = ?')
        .bind(tenantId)
        .all()
      const guest = (guestRows ?? []).find((g: any) => key && phoneKey(g.phone) === key) as
        | { id: string; name: string; phone: string; email: string | null }
        | undefined

      // Opt-out keyword
      if (STOP_RE.test(text)) {
        if (guest) {
          await db
            .prepare(
              `UPDATE guests SET whatsapp_opt_in = 0, unsubscribed_at = COALESCE(unsubscribed_at, ?), updated_at = ?
               WHERE id = ? AND tenant_id = ?`
            )
            .bind(nowIso, nowIso, guest.id, tenantId)
            .run()
          await db
            .prepare(
              `UPDATE campaign_recipients SET status = 'opted_out', error_reason = 'Replied STOP'
               WHERE tenant_id = ? AND guest_id = ? AND status = 'queued'`
            )
            .bind(tenantId, guest.id)
            .run()
          messageResults.push({ messageId: m.messageId, action: 'opted_out' })
        } else {
          messageResults.push({ messageId: m.messageId, action: 'stop_ignored_unknown_guest' })
        }
        continue
      }

      // Campaign reply matching: a recently sent recipient for this guest.
      if (guest) {
        const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
        const recipient = await db
          .prepare(
            `SELECT r.id, r.campaign_id, c.name AS campaign_name, c.created_by
             FROM campaign_recipients r
             JOIN campaigns c ON c.id = r.campaign_id AND c.tenant_id = r.tenant_id
             WHERE r.tenant_id = ? AND r.guest_id = ? AND r.replied_at IS NULL
               AND r.status IN ('sent', 'delivered', 'read')
               AND r.sent_at IS NOT NULL AND r.sent_at >= ?
             ORDER BY r.sent_at DESC LIMIT 1`
          )
          .bind(tenantId, guest.id, sinceIso)
          .first()

        if (recipient) {
          // Owner: first sales user, else campaign creator.
          const salesOwner = await db
            .prepare(`SELECT id FROM profiles WHERE tenant_id = ? AND role = 'sales' ORDER BY created_at ASC LIMIT 1`)
            .bind(tenantId)
            .first()
          const ownerId = salesOwner?.id || recipient.created_by || null

          const enquiryId = crypto.randomUUID()
          const noteLine = `[${nowIso}] Reply to "${recipient.campaign_name}": ${text || '(no text)'}`
          await db
            .prepare(
              `INSERT INTO enquiries
               (id, tenant_id, guest_name, phone, email, source, status, notes, source_campaign_id, assigned_to,
                follow_up_due_at, received_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'Campaign', 'new', ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              enquiryId,
              tenantId,
              guest.name || m.profileName || `WhatsApp ${guest.phone}`,
              guest.phone,
              guest.email || null,
              noteLine,
              recipient.campaign_id,
              ownerId,
              followUpDueAfterCallMade(),
              nowIso,
              nowIso,
              nowIso
            )
            .run()

          await db
            .prepare(
              `INSERT INTO enquiry_timeline (id, enquiry_id, tenant_id, event_type, payload, created_at)
               VALUES (?, ?, ?, 'campaign_reply', ?, ?)`
            )
            .bind(
              crypto.randomUUID(),
              enquiryId,
              tenantId,
              JSON.stringify({ campaign_id: recipient.campaign_id, recipient_id: recipient.id, text }),
              nowIso
            )
            .run()

          await db
            .prepare(
              `UPDATE campaign_recipients SET replied_at = ?, followup_enquiry_id = ? WHERE id = ? AND tenant_id = ?`
            )
            .bind(nowIso, enquiryId, recipient.id, tenantId)
            .run()

          messageResults.push({ messageId: m.messageId, action: 'campaign_reply', enquiryId })
          continue
        }
      }

      // Ordinary inbound message → create or update an enquiry.
      const r = await upsertEnquiryFromWhatsAppMessage(admin, tenantId, {
        from: m.from,
        text: m.text,
        profileName: m.profileName,
      })
      messageResults.push({ messageId: m.messageId, action: r.action, enquiryId: r.enquiryId })
    } catch (err) {
      console.error('[WhatsApp webhook] message failed', m.messageId, err)
      messageResults.push({ messageId: m.messageId, action: 'error' })
    }
  }

  return NextResponse.json({
    status: 'ok',
    statuses: statusResults.length,
    messages: messageResults.length,
    results: { statuses: statusResults, messages: messageResults },
  })
}
