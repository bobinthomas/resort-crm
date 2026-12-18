import { tenantDateOf } from './date-range'
import type { StayStatus, UserRole, EnquiryStatus } from '@/types'

/** One stay row as the Today view shows it. */
export type MyDayStay = {
  id: string
  guest_id: string
  guest_name: string
  phone: string
  check_in_date: string
  check_out_date: string
  status: StayStatus
  room_package: string | null
  host_name: string | null
  party_size: number | null
}

export type MyDayEnquiry = {
  id: string
  guest_name: string
  phone: string
  room_or_package_interest: string | null
  status: EnquiryStatus
  source: string
  source_campaign_id: string | null
  follow_up_due_at: string | null
  received_at: string | null
  created_at: string
}

export type MyDayPayload = {
  role: UserRole
  firstName: string
  now: string
  today: {
    date: string
    arrivals: MyDayStay[]
    inHouse: MyDayStay[]
    departures: MyDayStay[]
  }
  tomorrow: {
    date: string
    arrivals: MyDayStay[]
  }
  work: {
    followUpsDue: number
    followUps: MyDayEnquiry[]
    newEnquiries: number
    newEnquiryList: MyDayEnquiry[]
    interested: number
    interestedList: MyDayEnquiry[]
    campaignReplies: number
    campaignReplyList: MyDayEnquiry[]
    reviewsEnabled: boolean
    reviewNudgesDue: number
    readyToAsk: number
  }
}

/** Good morning / afternoon / evening, by India time. */
export function greetingFor(now: Date | number = Date.now()): string {
  const hour = Number(
    new Date((typeof now === 'number' ? now : now.getTime()) + 330 * 60 * 1000).toISOString().slice(11, 13)
  )
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function splitStaysByDate(
  rows: MyDayStay[],
  todayStr: string,
  tomorrowStr: string
): { today: MyDayPayload['today']; tomorrow: MyDayPayload['tomorrow'] } {
  const live = rows.filter((r) => r.status !== 'cancelled')
  const arrivals = live
    .filter((r) => r.check_in_date === todayStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))
  const departures = live
    .filter((r) => r.check_out_date === todayStr && r.check_in_date < todayStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))
  const inHouse = live
    .filter((r) => r.status === 'checked_in' && r.check_in_date <= todayStr && r.check_out_date > todayStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))
  const tomorrowArrivals = live
    .filter((r) => r.check_in_date === tomorrowStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))
  return {
    today: { date: todayStr, arrivals, inHouse, departures },
    tomorrow: { date: tomorrowStr, arrivals: tomorrowArrivals },
  }
}

export { tenantDateOf }
