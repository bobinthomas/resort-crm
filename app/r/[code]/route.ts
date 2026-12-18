import { getD1 } from '@/lib/review-requests-server'
import { REVIEW_CODE_RE, isLinkPreviewRequest } from '@/lib/review-requests'

/**
 * Public tracked review link: /r/{code}. No session (see middleware.ts).
 *
 * People are counted (first/last open, count) and sent to the clinic's Google
 * review page. Link-preview fetchers (WhatsApp builds a preview when staff
 * paste the link) and HEAD requests get a small page instead and are not
 * counted. Nothing about the visitor is stored, and no page here shows a
 * guest's name or phone.
 */

export const dynamic = 'force-dynamic'

// In-memory per-IP limit, same approach (and caveat) as app/api/public/enquiry.
const hits = new Map<string, number[]>()
const WINDOW_MS = 60 * 1000
const MAX_PER_WINDOW = 60

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => t > now - WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return false
}

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function html(body: string, status: number, head = '') {
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${head}</head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1f2937">${body}</body></html>`,
    { status, headers: { ...NO_STORE, 'Content-Type': 'text/html; charset=utf-8' } }
  )
}

function notFound() {
  return html('<h1 style="font-size:1.25rem">This link is not valid</h1><p>Please check the link you were sent.</p>', 404, '<title>Link not valid</title>')
}

async function handle(request: Request, code: string, method: 'GET' | 'HEAD') {
  const ip =
    request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (rateLimited(ip)) {
    return new Response('Too many requests', { status: 429, headers: { ...NO_STORE, 'Retry-After': '60' } })
  }

  if (!REVIEW_CODE_RE.test(code)) return notFound()

  const db = getD1()
  const row = await db
    .prepare(
      `SELECT r.id, r.cancelled_at, c.name AS clinic_name, c.google_review_url
       FROM review_requests r JOIN tenants c ON c.id = r.tenant_id
       WHERE r.code = ?`
    )
    .bind(code)
    .first()

  // A request always redirects only to its own clinic's link.
  const target = typeof row?.google_review_url === 'string' ? row.google_review_url.trim() : ''
  if (!row || !/^https:\/\//i.test(target)) return notFound()

  if (isLinkPreviewRequest(method, request.headers.get('user-agent'))) {
    const title = `Review ${escapeHtml(String(row.clinic_name || 'us'))} on Google`
    const url = escapeHtml(target)
    return html(
      `<p><a href="${url}">${title}</a></p>`,
      200,
      `<title>${title}</title><meta property="og:title" content="${title}"><meta property="og:type" content="website"><meta http-equiv="refresh" content="0;url=${url}">`
    )
  }

  // Cancelled requests still redirect but are not logged.
  if (!row.cancelled_at) {
    const nowIso = new Date().toISOString()
    await db
      .prepare(
        `UPDATE review_requests
         SET first_opened_at = COALESCE(first_opened_at, ?), last_opened_at = ?, open_count = open_count + 1
         WHERE id = ?`
      )
      .bind(nowIso, nowIso, row.id)
      .run()
  }

  return new Response(null, { status: 302, headers: { ...NO_STORE, Location: target } })
}

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return handle(request, code, 'GET')
}

export async function HEAD(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return handle(request, code, 'HEAD')
}
