import { getD1 } from '@/lib/guest-tags'
import { readUnsubscribeToken } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

function page(title: string, message: string, status: number): Response {
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>` +
      `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1f2937"><h1 style="font-size:1.25rem">${title}</h1><p>${message}</p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  )
}

/** GET /api/unsubscribe/[token] — one-click unsubscribe from campaign emails. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const decoded = await readUnsubscribeToken(token)
  if (!decoded) return page('Link not valid', 'This unsubscribe link is not valid.', 404)

  const db = getD1()
  const guest = await db
    .prepare('SELECT id, email_opt_in, unsubscribed_at FROM guests WHERE id = ? AND tenant_id = ?')
    .bind(decoded.guestId, decoded.tenantId)
    .first()
  if (!guest) return page('Link not valid', 'This unsubscribe link is not valid.', 404)

  const nowIso = new Date().toISOString()
  await db
    .prepare(`UPDATE guests SET email_opt_in = 0, unsubscribed_at = COALESCE(unsubscribed_at, ?), updated_at = ? WHERE id = ? AND tenant_id = ?`)
    .bind(nowIso, nowIso, decoded.guestId, decoded.tenantId)
    .run()
  await db
    .prepare(`UPDATE campaign_recipients SET status = 'opted_out', error_reason = 'Unsubscribed' WHERE tenant_id = ? AND guest_id = ? AND status = 'queued'`)
    .bind(decoded.tenantId, decoded.guestId)
    .run()

  return page('You are unsubscribed', 'You will no longer receive campaign emails from this property.', 200)
}
