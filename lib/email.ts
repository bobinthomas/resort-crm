/**
 * Transactional email via Resend (https://resend.com). Optional — skips if not configured.
 */

export type SendEmailResult = { ok: true; id?: string } | { ok: false; error: string }

export async function sendEmail(params: {
  to: string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string
  headers?: Record<string, string>
}): Promise<SendEmailResult> {
  const key = process.env.RESEND_API_KEY
  const from = params.from || process.env.EMAIL_FROM || 'ResortFlow <onboarding@resend.dev>'

  if (!key) {
    console.warn('[email] RESEND_API_KEY missing; skip send')
    return { ok: false, error: 'Email not configured' }
  }

  const to = params.to.filter(Boolean)
  if (to.length === 0) {
    return { ok: false, error: 'No recipients' }
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to,
      subject: params.subject,
      html: params.html,
      text: params.text ?? stripHtml(params.html),
      ...(params.replyTo ? { reply_to: params.replyTo } : {}),
      ...(params.headers ? { headers: params.headers } : {}),
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    console.error('[email] Resend error', res.status, errText)
    return { ok: false, error: errText || res.statusText }
  }

  let id: string | undefined
  try {
    const body = (await res.json()) as { id?: string }
    id = body?.id
  } catch {}
  return { ok: true, id }
}

function stripHtml(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function parseAlertEmailList(): string[] {
  const raw = process.env.NO_SHOW_ALERT_EMAILS ?? ''
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.includes('@'))
}
