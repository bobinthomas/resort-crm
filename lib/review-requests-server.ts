import { getCloudflareContext } from '@opennextjs/cloudflare'
import type { TenantSettings } from '@/lib/settings'
import {
  nudgeDueAskedBounds,
  readyToAskSinceDate,
  reviewRequestState,
  type ReviewClientSettings,
  type ReviewRequestView,
} from '@/lib/review-requests'
import { tenantDateOf } from '@/lib/date-range'
import type { ReviewRequest } from '@/types'

/**
 * Server-only reads for review requests that the query shim can't express
 * (IS NULL, COUNT, NOT EXISTS). These run raw SQL, which skips the shim's
 * tenant filter: every query here filters on tenant_id itself.
 */

export function getD1(): any {
  return (getCloudflareContext().env as any).DB
}

export async function countNudgeDue(db: any, tenantId: string, settings: TenantSettings, now = Date.now()): Promise<number> {
  const { askedAfter, askedAtOrBefore } = nudgeDueAskedBounds(settings, now)
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM review_requests
       WHERE tenant_id = ? AND cancelled_at IS NULL AND reviewed_at IS NULL
         AND closed_at IS NULL AND nudged_at IS NULL
         AND asked_at > ? AND asked_at <= ?`
    )
    .bind(tenantId, askedAfter, askedAtOrBefore)
    .first()
  return Number(row?.n ?? 0)
}

/** Guests with a checked-out stay in the last 7 local days and no request yet (cancelled aside). */
export async function countReadyToAsk(db: any, tenantId: string, now = Date.now()): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT s.guest_id) AS n FROM stays s
       WHERE s.tenant_id = ? AND s.status = 'checked_out'
         AND s.check_out_date >= ? AND s.check_out_date <= ?
         AND NOT EXISTS (
           SELECT 1 FROM review_requests r
           WHERE r.tenant_id = s.tenant_id AND r.guest_id = s.guest_id AND r.cancelled_at IS NULL
         )`
    )
    .bind(tenantId, readyToAskSinceDate(now), tenantDateOf(now))
    .first()
  return Number(row?.n ?? 0)
}

export function toReviewClientSettings(s: TenantSettings): ReviewClientSettings {
  return {
    enabled: s.reviews_enabled,
    hasReviewLink: !!s.google_review_url,
    tenantName: s.name,
    requestTemplate: s.review_request_template,
    nudgeTemplate: s.review_nudge_template,
    review_nudge_after_days: s.review_nudge_after_days,
    review_close_after_days: s.review_close_after_days,
  }
}

export function withState(row: ReviewRequest, settings: TenantSettings, now = Date.now()): ReviewRequestView {
  return { ...row, open_count: Number(row.open_count) || 0, state: reviewRequestState(row, settings, now) }
}
