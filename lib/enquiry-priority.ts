import type { Enquiry, EnquirySource } from '@/types'
import { enquiryReceivedAt, parseDbDate } from './utils'

function sourceBoost(source: EnquirySource): number {
  const map: Partial<Record<EnquirySource, number>> = {
    Instagram: 12,
    'Walk-in': 10,
    Google: 8,
    'Travel Portal': 8,
    'OTA': 8,
    Referral: 8,
    Campaign: 7,
    WhatsApp: 9,
    WOM: 6,
    Others: 4,
  }
  return map[source] ?? 5
}

/** Higher = needs attention sooner (heuristic, 0–100). */
export function enquiryPriorityScore(enquiry: Enquiry): number {
  const received = parseDbDate(enquiryReceivedAt(enquiry)).getTime()
  const ageDays = (Date.now() - received) / 86400000
  let score = Math.min(34, ageDays * 4)

  if (enquiry.status === 'new') score += 28
  else if (enquiry.status === 'contacted' || enquiry.status === 'follow_up') score += 18
  else score += 3

  const touches = enquiry.touch_count ?? 0
  score -= Math.min(22, touches * 5)

  score += sourceBoost(enquiry.source)

  if ((enquiry.status === 'contacted' || enquiry.status === 'follow_up') && enquiry.follow_up_due_at) {
    const due = parseDbDate(enquiry.follow_up_due_at).getTime()
    if (Date.now() >= due) score += 26
  }

  return Math.round(Math.max(0, Math.min(100, score)))
}
