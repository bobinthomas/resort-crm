/**
 * Meta WhatsApp Cloud API helpers.
 * - sendWhatsAppText: free-form text (only reaches guests inside the 24h window)
 * - sendWhatsAppTemplate: Meta-approved template payload (works outside the window)
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages
 */

export type SendWhatsAppResult =
  | { ok: true; messageId: string | null }
  | { ok: false; error: string }

function getConfig() {
  const token = process.env.WHATSAPP_API_KEY
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  return { token, phoneNumberId }
}

/** E.164 without +, digits only (e.g. 919876543210) */
export function normalizeWhatsAppRecipient(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  return digits
}

async function postMessage(payload: Record<string, unknown>): Promise<SendWhatsAppResult> {
  const { token, phoneNumberId } = getConfig()
  if (!token || !phoneNumberId) {
    console.warn('[whatsapp] WHATSAPP_API_KEY or WHATSAPP_PHONE_NUMBER_ID missing; skip send')
    return { ok: false, error: 'WhatsApp not configured' }
  }

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const errText = await res.text()
    console.error('[whatsapp] send failed', res.status, errText)
    return { ok: false, error: errText || res.statusText }
  }

  let messageId: string | null = null
  try {
    const body = (await res.json()) as { messages?: Array<{ id?: string }> }
    messageId = body?.messages?.[0]?.id ?? null
  } catch {}
  return { ok: true, messageId }
}

export async function sendWhatsAppText(toDigits: string, body: string): Promise<SendWhatsAppResult> {
  const to = normalizeWhatsAppRecipient(toDigits)
  return postMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: body.slice(0, 4096) },
  })
}

/**
 * Approved template message. `bodyParams` fills the template's {{1}}, {{2}}... variables.
 * `headerImageUrl` (optional) attaches an image header — used for campaign creatives.
 */
export async function sendWhatsAppTemplate(params: {
  to: string
  templateName: string
  languageCode?: string
  bodyParams?: string[]
  headerImageUrl?: string | null
}): Promise<SendWhatsAppResult> {
  const to = normalizeWhatsAppRecipient(params.to)
  const components: Record<string, unknown>[] = []

  if (params.headerImageUrl) {
    components.push({
      type: 'header',
      parameters: [{ type: 'image', image: { link: params.headerImageUrl } }],
    })
  }
  const bodyParams = (params.bodyParams ?? []).map((p) => ({ type: 'text', text: String(p ?? '') }))
  if (bodyParams.length > 0) {
    components.push({ type: 'body', parameters: bodyParams })
  }

  return postMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: params.templateName,
      language: { code: params.languageCode || 'en' },
      ...(components.length > 0 ? { components } : {}),
    },
  })
}

/**
 * Send using an approved template when one is configured; otherwise fall back to
 * plain text (delivered only inside the 24-hour service window). Returns the
 * message id so webhooks can match status updates.
 */
export async function sendWhatsAppPreferTemplate(params: {
  to: string
  templateName?: string | null
  languageCode?: string
  bodyParams?: string[]
  headerImageUrl?: string | null
  fallbackText: string
}): Promise<SendWhatsAppResult> {
  if (params.templateName?.trim()) {
    return sendWhatsAppTemplate({
      to: params.to,
      templateName: params.templateName.trim(),
      languageCode: params.languageCode,
      bodyParams: params.bodyParams,
      headerImageUrl: params.headerImageUrl,
    })
  }
  return sendWhatsAppText(params.to, params.fallbackText)
}
