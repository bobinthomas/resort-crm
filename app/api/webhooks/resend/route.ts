import { NextResponse } from 'next/server'
import { getD1 } from '@/lib/guest-tags'

export const dynamic = 'force-dynamic'

/**
 * POST /api/webhooks/resend — Resend email event webhook.
 * Events: email.delivered, email.opened, email.clicked, email.bounced, email.complained.
 * Signature (svix) is verified when RESEND_WEBHOOK_SECRET is set.
 */

async function verifySvix(request: Request, rawBody: string): Promise<boolean> {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  if (!secret) return true // verification not configured
  const id = request.headers.get('svix-id')
  const timestamp = request.headers.get('svix-timestamp')
  const signatureHeader = request.headers.get('svix-signature')
  if (!id || !timestamp || !signatureHeader) return false

  const secretBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signed = `${id}.${timestamp}.${rawBody}`
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signed))
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)))

  return signatureHeader
    .split(' ')
    .map((part) => part.split(',')[1])
    .filter(Boolean)
    .some((sig) => sig === expected)
}

export async function POST(request: Request) {
  const rawBody = await request.text()
  if (!(await verifySvix(request, rawBody))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let event: any
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const type = String(event?.type ?? '')
  const emailId = event?.data?.email_id
  if (!type || !emailId) return NextResponse.json({ ok: true, ignored: true })

  const db = getD1()
  const nowIso = new Date().toISOString()

  if (type === 'email.delivered') {
    await db
      .prepare(
        `UPDATE campaign_recipients
         SET status = CASE WHEN status IN ('read', 'failed', 'opted_out') THEN status ELSE 'delivered' END,
             delivered_at = COALESCE(delivered_at, ?)
         WHERE provider_message_id = ?`
      )
      .bind(nowIso, emailId)
      .run()
  } else if (type === 'email.opened') {
    await db
      .prepare(`UPDATE campaign_recipients SET opened_at = COALESCE(opened_at, ?) WHERE provider_message_id = ?`)
      .bind(nowIso, emailId)
      .run()
  } else if (type === 'email.clicked') {
    await db
      .prepare(
        `UPDATE campaign_recipients
         SET clicked_at = COALESCE(clicked_at, ?), opened_at = COALESCE(opened_at, ?)
         WHERE provider_message_id = ?`
      )
      .bind(nowIso, nowIso, emailId)
      .run()
  } else if (type === 'email.bounced') {
    await db
      .prepare(
        `UPDATE campaign_recipients SET bounced_at = COALESCE(bounced_at, ?), status = 'failed', error_reason = 'bounced'
         WHERE provider_message_id = ?`
      )
      .bind(nowIso, emailId)
      .run()
  } else if (type === 'email.complained') {
    await db
      .prepare(
        `UPDATE campaign_recipients SET bounced_at = COALESCE(bounced_at, ?), status = 'failed', error_reason = 'complained'
         WHERE provider_message_id = ?`
      )
      .bind(nowIso, emailId)
      .run()
  }

  return NextResponse.json({ ok: true })
}
