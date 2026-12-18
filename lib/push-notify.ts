import { buildPushPayload } from '@block65/webcrypto-web-push'
import type { PushSubscription } from '@block65/webcrypto-web-push'
import { createAdminClient } from '@/lib/supabase/admin'

function getVapidDetails() {
  const publicKey =
    process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_CONTACT_EMAIL ?? 'mailto:support@example.com'
  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey, subject }
}

export async function sendPushToTenant(
  tenantId: string,
  payload: { title: string; body: string; url?: string }
): Promise<{ sent: number; errors: string[] }> {
  const errors: string[] = []
  const vapid = getVapidDetails()
  if (!vapid) {
    return { sent: 0, errors: ['VAPID keys not configured'] }
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    return { sent: 0, errors: [String(e)] }
  }

  const { data: rows, error } = await admin
    .from('push_subscriptions')
    .select('subscription_json')
    .eq('tenant_id', tenantId)

  if (error) {
    return { sent: 0, errors: [error.message] }
  }

  const bodyData = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? '/',
  })

  let sent = 0
  for (const row of rows ?? []) {
    const sub = row.subscription_json as PushSubscription
    if (!sub?.endpoint) continue
    try {
      const pushPayload = await buildPushPayload(
        {
          data: bodyData,
          options: {
            ttl: 3600,
            urgency: 'high',
          },
        },
        sub,
        vapid
      )
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: pushPayload.headers,
        body: pushPayload.body as any,
      })
      if (!res.ok) {
        throw new Error(`Push service returned status ${res.status}: ${await res.text()}`)
      }
      sent += 1
    } catch (e) {
      errors.push(String(e))
    }
  }

  return { sent, errors }
}

/** Backwards-compatible alias. */
export const sendPushToClinic = sendPushToTenant

