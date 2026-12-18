import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Settings, Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { tenantDateOf, startOfTenantDay } from '@/lib/date-range'
import { DONE_WINDOW_DAYS, DAY_MS, readyToAskSinceDate, reviewOutcomeAt } from '@/lib/review-requests'
import { getD1, toReviewClientSettings, withState } from '@/lib/review-requests-server'
import { ReviewsBoard, type ReadyRow, type ReviewRow } from '@/components/reviews/ReviewsBoard'
import type { Guest, ReviewRequest } from '@/types'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<{ month?: string }> }

/** Rows by id in chunks (D1 caps bound parameters per statement). */
async function selectByIds(db: any, sql: (placeholders: string) => string, tenantId: string, ids: string[]) {
  const out: any[] = []
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90)
    const { results } = await db
      .prepare(sql(chunk.map(() => '?').join(',')))
      .bind(tenantId, ...chunk)
      .all()
    out.push(...(results ?? []))
  }
  return out
}

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

export default async function ReviewsPage({ searchParams }: Props) {
  const { month: monthParam } = await searchParams
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)

  const header = (
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
        Google reviews
      </h1>
      <p className="mt-1 text-sm text-gray-500">Ask every guest the same way, nudge once, and mark who reviewed.</p>
    </div>
  )

  if (!settings.reviews_enabled || !settings.google_review_url) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-xl border border-line bg-white p-8 text-center shadow-sm">
          <p className="text-base font-semibold text-ink">
            {settings.reviews_enabled ? 'Add your Google review link to start asking' : 'Review requests are turned off'}
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {settings.reviews_enabled
              ? 'In your Google Business Profile, choose Ask for reviews and copy the link.'
              : 'Turn them on again in Settings → Reviews. Earlier requests are kept.'}
          </p>
          <Link
            href="/settings/reviews"
            className="mt-4 inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            <Settings className="h-4 w-4" />
            Settings → Reviews
          </Link>
        </div>
      </div>
    )
  }

  const db = getD1()
  const now = Date.now()
  const thisMonth = tenantDateOf(now).slice(0, 7)
  const month = monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) && monthParam <= thisMonth ? monthParam : thisMonth
  const monthStart = startOfTenantDay(`${month}-01`)
  const monthEnd = startOfTenantDay(`${nextMonth(month)}-01`)

  const { results: requestRows } = await db
    .prepare(`SELECT * FROM review_requests WHERE tenant_id = ? AND cancelled_at IS NULL ORDER BY asked_at DESC`)
    .bind(auth.tenantId)
    .all()
  const requests = ((requestRows ?? []) as ReviewRequest[]).map((r) => withState(r, settings, now))

  // Ready to ask: stays checked out in the last 7 India-time days, guest never asked (cancelled aside).
  const { results: readyAppts } = await db
    .prepare(
      `SELECT a.id, a.guest_id, a.check_out_date, a.room_package FROM stays a
       WHERE a.tenant_id = ? AND a.status = 'checked_out'
         AND a.check_out_date >= ?
         AND a.check_out_date <= ?
         AND NOT EXISTS (
           SELECT 1 FROM review_requests r
           WHERE r.tenant_id = a.tenant_id AND r.guest_id = a.guest_id AND r.cancelled_at IS NULL
         )
       ORDER BY a.check_out_date DESC`
    )
    .bind(auth.tenantId, readyToAskSinceDate(now), tenantDateOf(now))
    .all()
  const readySeen = new Set<string>()
  const readyLatest = ((readyAppts ?? []) as any[]).filter((a) => {
    if (readySeen.has(a.guest_id)) return false
    readySeen.add(a.guest_id)
    return true
  })

  // Only what the sections show needs guest rows.
  const doneSince = now - DONE_WINDOW_DAYS * DAY_MS
  const visible = requests.filter((r) => {
    if (r.state === 'reviewed' || r.state === 'no_review') {
      const at = reviewOutcomeAt(r, settings, now)
      return at !== null && at >= doneSince
    }
    return true
  })

  const guestIds = Array.from(new Set([...visible.map((r) => r.guest_id), ...readyLatest.map((a) => a.guest_id)]))
  const guests = (await selectByIds(
    db,
    (ph) => `SELECT * FROM guests WHERE tenant_id = ? AND id IN (${ph})`,
    auth.tenantId,
    guestIds
  )) as Guest[]
  const apptIds = Array.from(new Set(visible.map((r) => r.stay_id).filter(Boolean) as string[]))
  const appts = await selectByIds(
    db,
    (ph) => `SELECT id, room_package FROM stays WHERE tenant_id = ? AND id IN (${ph})`,
    auth.tenantId,
    apptIds
  )
  const treatmentByAppt = new Map(appts.map((a: any) => [a.id as string, (a.room_package as string) || null]))
  const guestById = new Map(guests.map((p) => [p.id, p]))

  const rows: ReviewRow[] = visible
    .filter((r) => guestById.has(r.guest_id))
    .map((r) => ({
      request: r,
      guest: guestById.get(r.guest_id)!,
      treatment: r.stay_id ? treatmentByAppt.get(r.stay_id) ?? null : null,
      outcomeAt: reviewOutcomeAt(r, settings, now),
    }))

  const ready: ReadyRow[] = readyLatest
    .filter((a) => guestById.has(a.guest_id))
    .map((a) => ({
      stayId: a.id,
      scheduledAt: a.check_out_date,
      treatment: a.room_package || null,
      guest: guestById.get(a.guest_id)!,
    }))

  // Month numbers: requests asked in the month, cancelled ones excluded.
  const inMonth = requests.filter((r) => r.asked_at >= monthStart && r.asked_at < monthEnd)
  const stats = {
    asked: inMonth.length,
    opened: inMonth.filter((r) => !!r.first_opened_at).length,
    reviewed: inMonth.filter((r) => !!r.reviewed_at).length,
  }

  return (
    <div className="space-y-6">
      <ReviewsBoard
        header={header}
        settings={toReviewClientSettings(settings)}
        month={month}
        thisMonth={thisMonth}
        stats={stats}
        rows={rows}
        ready={ready}
      />
    </div>
  )
}
