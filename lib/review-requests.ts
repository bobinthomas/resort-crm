import { renderTemplate } from '@/lib/settings'
import { parseDbDate } from '@/lib/utils'
import { addDaysToDateStr, tenantDateOf, formatTenantDateTime, startOfTenantDay } from '@/lib/date-range'
import type { ReviewRequest, ReviewRequestState } from '@/types'

/**
 * Google review requests: the rules every screen, API check, badge and digest
 * share. Pure (no DB, no React), so it runs on the server and in the browser
 * and can be unit-tested.
 */

export const DAY_MS = 24 * 60 * 60 * 1000
/** Undo an ask or a nudge for this long after it was made. */
export const UNDO_WINDOW_MS = DAY_MS
/** Done shows outcomes from this many days back. */
export const DONE_WINDOW_DAYS = 30
/** Ready to ask lists checked-out stays from this many local days (today included). */
export const READY_TO_ASK_DAYS = 7
export const MESSAGE_MAX_LENGTH = 1000

export type ReviewTimingSettings = {
  review_nudge_after_days: number
  review_close_after_days: number
}

type StateRow = Pick<ReviewRequest, 'asked_at' | 'nudged_at' | 'reviewed_at' | 'closed_at' | 'cancelled_at'>

function ms(ts: string | null | undefined): number | null {
  if (!ts) return null
  const t = parseDbDate(ts).getTime()
  return Number.isNaN(t) ? null : t
}

export function reviewRequestState(
  row: StateRow,
  settings: ReviewTimingSettings,
  now: Date | number = Date.now()
): ReviewRequestState {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const nudgeAfter = settings.review_nudge_after_days * DAY_MS
  const closeAfter = settings.review_close_after_days * DAY_MS

  if (row.cancelled_at) return 'cancelled'
  if (row.reviewed_at) return 'reviewed'
  if (row.closed_at) return 'no_review'

  const nudged = ms(row.nudged_at)
  if (nudged !== null) return nowMs - nudged < closeAfter ? 'nudged' : 'no_review'

  const asked = ms(row.asked_at) ?? nowMs
  const age = nowMs - asked
  if (age < nudgeAfter) return 'waiting'
  if (age < nudgeAfter + closeAfter) return 'nudge_due'
  return 'no_review'
}

export function isOpenState(state: ReviewRequestState): boolean {
  return state === 'waiting' || state === 'nudge_due' || state === 'nudged'
}

export function reviewOutcomeAt(row: StateRow, settings: ReviewTimingSettings, now: Date | number = Date.now()): number | null {
  const state = reviewRequestState(row, settings, now)
  if (state === 'reviewed') return ms(row.reviewed_at)
  if (state !== 'no_review') return null
  if (row.closed_at) return ms(row.closed_at)
  const closeAfter = settings.review_close_after_days * DAY_MS
  const nudged = ms(row.nudged_at)
  if (nudged !== null) return nudged + closeAfter
  const asked = ms(row.asked_at)
  return asked === null ? null : asked + (settings.review_nudge_after_days * DAY_MS + closeAfter)
}

export function nudgeDueAskedBounds(settings: ReviewTimingSettings, now: Date | number = Date.now()) {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const nudgeAfter = settings.review_nudge_after_days * DAY_MS
  const closeAfter = settings.review_close_after_days * DAY_MS
  return {
    askedAfter: new Date(nowMs - nudgeAfter - closeAfter).toISOString(),
    askedAtOrBefore: new Date(nowMs - nudgeAfter).toISOString(),
  }
}

/** ISO instant from which checked-out stays count for Ready to ask. */
export function readyToAskSince(now: Date | number = Date.now()): string {
  return startOfTenantDay(addDaysToDateStr(tenantDateOf(now), -(READY_TO_ASK_DAYS - 1)))
}

/** First local date (yyyy-MM-dd) from which checked-out stays count for Ready to ask. */
export function readyToAskSinceDate(now: Date | number = Date.now()): string {
  return addDaysToDateStr(tenantDateOf(now), -(READY_TO_ASK_DAYS - 1))
}

export function canCancelAsk(
  row: Pick<ReviewRequest, 'asked_at' | 'open_count' | 'cancelled_at' | 'reviewed_at'>,
  now: Date | number = Date.now()
): boolean {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const asked = ms(row.asked_at)
  return (
    !row.cancelled_at &&
    !row.reviewed_at &&
    !(Number(row.open_count) > 0) &&
    asked !== null &&
    nowMs - asked < UNDO_WINDOW_MS
  )
}

export function canUndoNudge(
  row: Pick<ReviewRequest, 'nudged_at' | 'cancelled_at' | 'reviewed_at' | 'closed_at'>,
  now: Date | number = Date.now()
): boolean {
  const nowMs = typeof now === 'number' ? now : now.getTime()
  const nudged = ms(row.nudged_at)
  return !row.cancelled_at && !row.reviewed_at && !row.closed_at && nudged !== null && nowMs - nudged < UNDO_WINDOW_MS
}

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export const REVIEW_CODE_RE = /^[0-9A-Za-z]{8}$/

export function newReviewCode(): string {
  let out = ''
  const buf = new Uint8Array(16)
  while (out.length < 8) {
    crypto.getRandomValues(buf)
    for (const b of buf) {
      if (b < 248 && out.length < 8) out += BASE62[b % 62]
    }
  }
  return out
}

export function reviewLink(code: string, baseUrl?: string | null): string {
  const base = (baseUrl || (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_APP_URL : '') || '').replace(/\/$/, '')
  return `${base}/r/${code}`
}

export function buildReviewMessage(template: string, vars: Record<string, string> & { review_link: string }): string {
  const rendered = renderTemplate(template, vars).trim()
  if (!vars.review_link || rendered.includes(vars.review_link)) return rendered
  return rendered ? `${rendered} ${vars.review_link}` : vars.review_link
}

export function firstName(name: string | null | undefined): string {
  const first = String(name ?? '').trim().split(/\s+/)[0]
  return first || 'there'
}

/** Name and resort filled in, `{review_link}` left for the server. */
export function draftReviewMessage(template: string, guestName: string | null | undefined, tenantName: string): string {
  return renderTemplate(template, { name: firstName(guestName), tenant_name: tenantName })
}

export const LINK_PREVIEW_UA_RE = /WhatsApp|facebookexternalhit|Facebot|TelegramBot|Slackbot|Twitterbot|bot|crawler|spider|preview/i

export function isLinkPreviewRequest(method: string, userAgent: string | null | undefined): boolean {
  return method.toUpperCase() === 'HEAD' || LINK_PREVIEW_UA_RE.test(userAgent ?? '')
}

const GOOGLE_REVIEW_HOSTS = new Set(['g.page', 'search.google.com', 'www.google.com', 'maps.app.goo.gl'])

export function isValidGoogleReviewUrl(raw: string | null | undefined): boolean {
  try {
    const u = new URL(String(raw ?? '').trim())
    return u.protocol === 'https:' && GOOGLE_REVIEW_HOSTS.has(u.hostname.toLowerCase())
  } catch {
    return false
  }
}

export function shortReviewDate(ts: string | number | null | undefined): string {
  if (ts === null || ts === undefined || ts === '') return ''
  const t = typeof ts === 'number' ? ts : parseDbDate(ts).getTime()
  return formatTenantDateTime(t, { year: false, time: false })
}

export const REVIEW_STATE_LABELS: Record<ReviewRequestState, string> = {
  waiting: 'Waiting',
  nudge_due: 'Nudge due',
  nudged: 'Nudged',
  reviewed: 'Reviewed',
  no_review: 'No review',
  cancelled: 'Cancelled',
}

export type ReviewClientSettings = ReviewTimingSettings & {
  enabled: boolean
  hasReviewLink: boolean
  tenantName: string
  requestTemplate: string
  nudgeTemplate: string
}

export type ReviewRequestView = ReviewRequest & { state: ReviewRequestState }

export function currentRequestFor<T extends StateRow & { asked_at: string }>(rows: T[]): T | null {
  const live = rows.filter((r) => !r.cancelled_at)
  if (live.length === 0) return null
  return [...live].sort((a, b) => (ms(b.asked_at) ?? 0) - (ms(a.asked_at) ?? 0))[0]
}
