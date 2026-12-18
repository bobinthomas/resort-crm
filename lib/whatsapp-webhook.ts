/**
 * Meta WhatsApp Cloud API – webhook payload shapes (messages + delivery statuses).
 */

export type InboundMessage = {
  from: string
  messageId: string
  text?: string
  profileName?: string
  type?: string
}

export type StatusUpdate = {
  messageId: string
  status: 'sent' | 'delivered' | 'read' | 'failed' | string
  recipientId?: string
  error?: string
  timestamp?: string
}

export type ParsedWhatsAppWebhook = {
  messages: InboundMessage[]
  statuses: StatusUpdate[]
}

function messageText(msg: any): string | undefined {
  if (typeof msg?.text?.body === 'string') return msg.text.body
  if (typeof msg?.button?.text === 'string') return msg.button.text
  if (typeof msg?.interactive?.button_reply?.title === 'string') return msg.interactive.button_reply.title
  if (typeof msg?.interactive?.list_reply?.title === 'string') return msg.interactive.list_reply.title
  return undefined
}

export function parseWhatsAppWebhook(body: unknown): ParsedWhatsAppWebhook {
  const out: ParsedWhatsAppWebhook = { messages: [], statuses: [] }
  if (!body || typeof body !== 'object') return out

  const obj = body as Record<string, unknown>
  if (obj.object !== 'whatsapp_business_account') return out

  const entry = Array.isArray(obj.entry) ? obj.entry : []
  for (const ent of entry) {
    if (!ent || typeof ent !== 'object') continue
    const changes = Array.isArray((ent as { changes?: unknown }).changes)
      ? (ent as { changes: unknown[] }).changes
      : []

    for (const ch of changes) {
      if (!ch || typeof ch !== 'object') continue
      const value = (ch as { value?: unknown }).value
      if (!value || typeof value !== 'object') continue
      const v = value as {
        messages?: unknown[]
        statuses?: unknown[]
        contacts?: { profile?: { name?: string }; wa_id?: string }[]
      }

      const contacts = v.contacts ?? []
      const nameByWa = new Map<string, string>()
      for (const c of contacts) {
        if (c?.wa_id && c.profile?.name) nameByWa.set(c.wa_id, c.profile.name)
      }

      for (const m of Array.isArray(v.messages) ? v.messages : []) {
        if (!m || typeof m !== 'object') continue
        const msg = m as { from?: string; id?: string; type?: string }
        if (!msg.from || !msg.id) continue
        const text = messageText(msg)
        // Only keep messages that carry text/button content.
        if (text === undefined) continue
        out.messages.push({
          from: msg.from,
          messageId: msg.id,
          text,
          profileName: nameByWa.get(msg.from),
          type: msg.type,
        })
      }

      for (const s of Array.isArray(v.statuses) ? v.statuses : []) {
        if (!s || typeof s !== 'object') continue
        const st = s as {
          id?: string
          status?: string
          recipient_id?: string
          timestamp?: string
          errors?: Array<{ title?: string; message?: string; error_data?: { details?: string } }>
        }
        if (!st.id || !st.status) continue
        const err = (st.errors ?? [])
          .map((e) => e.error_data?.details || e.message || e.title)
          .filter(Boolean)
          .join('; ')
        out.statuses.push({
          messageId: st.id,
          status: st.status,
          recipientId: st.recipient_id,
          error: err || undefined,
          timestamp: st.timestamp,
        })
      }
    }
  }

  return out
}
