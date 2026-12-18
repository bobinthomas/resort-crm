import type { Enquiry } from '@/types'
import { enquiryReceivedAt, parseDbDate } from './utils'

/** No logged contact for this long → show in queue when follow_up_due_at is not set */
export const FOLLOW_UP_STALE_MS = 24 * 60 * 60 * 1000

type FollowUpCheck = Pick<Enquiry, 'status' | 'follow_up_due_at' | 'last_contacted_at' | 'received_at' | 'created_at'>

function isContactedOverdue(enquiry: FollowUpCheck, now: number): boolean {
  if (enquiry.status !== 'contacted' && enquiry.status !== 'follow_up') return false
  if (enquiry.follow_up_due_at) {
    return now >= parseDbDate(enquiry.follow_up_due_at).getTime()
  }
  if (enquiry.status === 'follow_up') return true
  const refMs = parseDbDate(enquiry.last_contacted_at ?? enquiryReceivedAt(enquiry)).getTime()
  return now - refMs >= FOLLOW_UP_STALE_MS
}

export function enquiriesDueForFollowUp(enquiries: Enquiry[]): Enquiry[] {
  const now = Date.now()
  const stale = enquiries.filter((e) => isContactedOverdue(e, now))
  stale.sort((a, b) => {
    const da = a.follow_up_due_at ? parseDbDate(a.follow_up_due_at).getTime() : Number.POSITIVE_INFINITY
    const db = b.follow_up_due_at ? parseDbDate(b.follow_up_due_at).getTime() : Number.POSITIVE_INFINITY
    if (da !== db) return da - db
    return (
      parseDbDate(a.last_contacted_at ?? enquiryReceivedAt(a)).getTime() -
      parseDbDate(b.last_contacted_at ?? enquiryReceivedAt(b)).getTime()
    )
  })
  return stale
}

/** For cron / analytics: count enquiries needing follow-up in a tenant */
export function countEnquiriesDueForFollowUp(enquiries: FollowUpCheck[]): number {
  const now = Date.now()
  return enquiries.filter((e) => isContactedOverdue(e, now)).length
}
