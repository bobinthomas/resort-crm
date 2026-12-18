import type { Enquiry, EnquiryStatus } from '@/types'
import { addDaysToDateStr, tenantDateOf, daysInclusive, formatTenantDateTime } from '@/lib/date-range'
import { enquiryReceivedAt, parseDbDate } from '@/lib/utils'
import { FOLLOW_UP_STALE_MS } from '@/lib/enquiry-follow-up'

/**
 * How the Enquiries page triages: every enquiry lands in exactly one group,
 * checked in this order, and each gets a "Next step" label for its row.
 *
 *  closed    — converted or lost
 *  overdue   — follow-up date was before today (IST)
 *  due_today — follow-up date is today, or contacted 24h+ ago with no date set
 *  new       — never contacted
 *  upcoming  — everything else: follow-up later, interested
 */
export type EnquiryGroup = 'overdue' | 'due_today' | 'new' | 'upcoming' | 'closed'

export const GROUP_ORDER: EnquiryGroup[] = ['overdue', 'due_today', 'new', 'upcoming', 'closed']

export const GROUP_LABELS: Record<EnquiryGroup, string> = {
  overdue: 'Overdue',
  due_today: 'Follow-up due today',
  new: 'New, not contacted',
  upcoming: 'Upcoming',
  closed: 'Closed',
}

/** What the four count cards at the top filter by. Converted is part of "closed". */
export type TriageKey = 'overdue' | 'due_today' | 'new' | 'converted'

export const CLOSED_STATUSES: EnquiryStatus[] = ['converted', 'lost']

export type TouchOutcome = 'no_reply' | 'interested' | 'booked' | 'not_interested'

export const OUTCOME_LABELS: Record<TouchOutcome, string> = {
  no_reply: 'No reply yet',
  interested: 'Interested',
  booked: 'Booked a stay',
  not_interested: 'Not interested',
}

export function outcomeFromLabel(label: unknown): TouchOutcome | undefined {
  return (Object.keys(OUTCOME_LABELS) as TouchOutcome[]).find((k) => OUTCOME_LABELS[k] === label)
}

export function enquiryGroup(enquiry: Enquiry, now: number = Date.now()): EnquiryGroup {
  if (CLOSED_STATUSES.includes(enquiry.status)) return 'closed'

  const today = tenantDateOf(now)
  if (enquiry.follow_up_due_at) {
    const dueDay = tenantDateOf(parseDbDate(enquiry.follow_up_due_at))
    if (dueDay < today) return 'overdue'
    if (dueDay === today) return 'due_today'
  } else if (enquiry.status === 'contacted') {
    const lastTouch = parseDbDate(enquiry.last_contacted_at ?? enquiryReceivedAt(enquiry)).getTime()
    if (now - lastTouch >= FOLLOW_UP_STALE_MS) return 'due_today'
  } else if (enquiry.status === 'follow_up') {
    return 'due_today'
  }

  if (enquiry.status === 'new') return 'new'
  return 'upcoming'
}

export function matchesTriage(enquiry: Enquiry, key: TriageKey, now: number = Date.now()): boolean {
  return key === 'converted' ? enquiry.status === 'converted' : enquiryGroup(enquiry, now) === key
}

export type StepTone = 'red' | 'amber' | 'blue' | 'green' | 'neutral'

export type NextStep = { label: string; tone: StepTone; detail: string }

function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

function noteSnippet(notes: string | undefined): string | null {
  const line = notes?.trim().split('\n')[0]?.trim()
  return line || null
}

export function nextStep(enquiry: Enquiry, lastOutcome: TouchOutcome | undefined, now: number = Date.now()): NextStep {
  const group = enquiryGroup(enquiry, now)
  const touches = enquiry.touch_count ?? 0
  const note = noteSnippet(enquiry.notes)
  const history = [
    touches > 0 ? `${ordinal(touches)} touch` : group === 'new' ? 'Not contacted yet' : null,
    lastOutcome ? `last: ${OUTCOME_LABELS[lastOutcome].toLowerCase()}` : null,
    note,
  ]
    .filter(Boolean)
    .join(' · ')

  switch (group) {
    case 'overdue': {
      const days = daysInclusive(tenantDateOf(parseDbDate(enquiry.follow_up_due_at!)), tenantDateOf(now)) - 1
      return { label: `Overdue ${days} ${days === 1 ? 'day' : 'days'}`, tone: 'red', detail: history }
    }
    case 'due_today':
      return { label: 'Follow up', tone: 'amber', detail: history }
    case 'new':
      return { label: 'First call', tone: 'blue', detail: history }
    case 'closed':
      if (enquiry.status === 'converted') return { label: 'Converted', tone: 'green', detail: history }
      return { label: 'Lost', tone: 'neutral', detail: enquiry.lost_reason || history }
    case 'upcoming': {
      if (enquiry.status === 'interested') return { label: 'Interested', tone: 'neutral', detail: history }
      if (!enquiry.follow_up_due_at) return { label: 'Follow up', tone: 'neutral', detail: history }
      const due = parseDbDate(enquiry.follow_up_due_at)
      const when =
        tenantDateOf(due) === addDaysToDateStr(tenantDateOf(now), 1)
          ? 'tomorrow'
          : formatTenantDateTime(due, { time: false, year: false })
      return { label: `Follow up ${when}`, tone: 'neutral', detail: history }
    }
  }
}

/** Order within a group: most urgent first. */
export function compareInGroup(group: EnquiryGroup, a: Enquiry, b: Enquiry): number {
  const time = (ts: string | null | undefined, fallback: number) => (ts ? parseDbDate(ts).getTime() : fallback)
  const received = (e: Enquiry) => parseDbDate(enquiryReceivedAt(e)).getTime()

  switch (group) {
    case 'overdue':
    case 'due_today':
    case 'upcoming':
      return (
        time(a.follow_up_due_at, Infinity) - time(b.follow_up_due_at, Infinity) ||
        time(a.last_contacted_at, received(a)) - time(b.last_contacted_at, received(b))
      )
    case 'new':
      return received(b) - received(a)
    case 'closed':
      return time(b.updated_at, 0) - time(a.updated_at, 0)
  }
}

export function groupEnquiries(enquiries: Enquiry[], now: number = Date.now()): Record<EnquiryGroup, Enquiry[]> {
  const groups: Record<EnquiryGroup, Enquiry[]> = { overdue: [], due_today: [], new: [], upcoming: [], closed: [] }
  for (const enquiry of enquiries) groups[enquiryGroup(enquiry, now)].push(enquiry)
  for (const g of GROUP_ORDER) groups[g].sort((a, b) => compareInGroup(g, a, b))
  return groups
}

export function triageCounts(enquiries: Enquiry[], now: number = Date.now()): Record<TriageKey, number> {
  const counts: Record<TriageKey, number> = { overdue: 0, due_today: 0, new: 0, converted: 0 }
  for (const enquiry of enquiries) {
    if (enquiry.status === 'converted') counts.converted += 1
    const group = enquiryGroup(enquiry, now)
    if (group === 'overdue' || group === 'due_today' || group === 'new') counts[group] += 1
  }
  return counts
}
