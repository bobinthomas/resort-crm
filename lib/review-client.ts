'use client'

import { toast } from 'sonner'
import type { ReviewRequestView } from '@/lib/review-requests'

/** Fired after any review request change, so badges and lists refetch. */
export const REVIEWS_CHANGED_EVENT = 'resortflow:reviews-changed'

export function announceReviewsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(REVIEWS_CHANGED_EVENT))
}

export type ReviewAction = 'nudge' | 'undo_nudge' | 'mark_reviewed' | 'unmark_reviewed' | 'skip' | 'cancel'

export async function patchReviewRequest(
  id: string,
  action: ReviewAction,
  extra: Record<string, unknown> = {}
): Promise<{ request: ReviewRequestView; whatsappUrl?: string }> {
  const res = await fetch(`/api/review-requests/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extra }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: res.status, body: j })
  announceReviewsChanged()
  return j
}

/**
 * Browsers block window.open after an await. Open a blank tab inside the
 * click, then point it at WhatsApp once the API answers; close it on failure.
 */
export async function openWhatsAppAfter<T extends { whatsappUrl?: string }>(work: () => Promise<T>): Promise<T> {
  const tab = typeof window !== 'undefined' ? window.open('', '_blank') : null
  try {
    const result = await work()
    if (result.whatsappUrl) {
      if (tab && !tab.closed) {
        tab.opener = null
        tab.location.href = result.whatsappUrl
      } else {
        window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer')
      }
    } else {
      tab?.close()
    }
    return result
  } catch (e) {
    tab?.close()
    throw e
  }
}

export async function markReviewed(requestId: string) {
  try {
    await patchReviewRequest(requestId, 'mark_reviewed')
    toast.success('Marked reviewed')
  } catch (e: any) {
    toast.error(e.message || 'Could not mark reviewed')
  }
}

export async function runReviewAction(id: string, action: ReviewAction, success: string) {
  try {
    await patchReviewRequest(id, action)
    toast.success(success)
    return true
  } catch (e: any) {
    toast.error(e.message || 'Something went wrong')
    return false
  }
}
