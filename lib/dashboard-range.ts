import {
  addDaysToDateStr,
  tenantDateOf,
  daysInclusive,
  endOfTenantDay,
  isYyyyMmDd,
  startOfTenantDay,
} from '@/lib/date-range'
import { parseDbDate } from '@/lib/utils'

export type DashboardRangeKey = 'today' | '7d' | '30d' | '90d' | 'custom'

const DAY_MS = 24 * 60 * 60 * 1000

/** Length in days of each fixed "last N days" preset (today counts as day 1). */
const PRESET_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const

export type ResolvedDashboardRange = {
  key: DashboardRangeKey
  fromIso: string
  toIso: string
  prevFromIso: string
  prevToIso: string
}

/** Inclusive IST days [from, to], plus the same-length window just before it. */
function dayWindow(key: DashboardRangeKey, from: string, to: string): ResolvedDashboardRange {
  const days = daysInclusive(from, to)
  const prevTo = addDaysToDateStr(from, -1)
  return {
    key,
    fromIso: startOfTenantDay(from),
    toIso: endOfTenantDay(to),
    prevFromIso: startOfTenantDay(addDaysToDateStr(prevTo, -(days - 1))),
    prevToIso: endOfTenantDay(prevTo),
  }
}

/**
 * Enquiry window for dashboard filters: IST calendar days, except "today", which
 * is a rolling 24 hours. Previous window is the same length immediately
 * before the current one (for deltas).
 * `customFrom`/`customTo` (yyyy-MM-dd, inclusive) are only read for the `custom` range.
 */
export function resolveDashboardRange(
  range: string | null,
  customFrom?: string,
  customTo?: string
): ResolvedDashboardRange {
  if (range === 'today') {
    const now = Date.now()
    return {
      key: 'today',
      fromIso: new Date(now - DAY_MS).toISOString(),
      toIso: new Date(now).toISOString(),
      prevFromIso: new Date(now - 2 * DAY_MS).toISOString(),
      prevToIso: new Date(now - DAY_MS).toISOString(),
    }
  }

  if (range === 'custom' && isYyyyMmDd(customFrom) && isYyyyMmDd(customTo)) {
    const [start, end] = customFrom <= customTo ? [customFrom, customTo] : [customTo, customFrom]
    return dayWindow('custom', start, end)
  }

  const key = range === '30d' || range === '90d' ? range : '7d'
  const today = tenantDateOf()
  return dayWindow(key, addDaysToDateStr(today, -(PRESET_DAYS[key] - 1)), today)
}

/** Split [from, to] into 7 consecutive buckets (inclusive window). */
export function bucketIndex(isoDate: string, fromMs: number, toMs: number): number | null {
  const t = parseDbDate(isoDate).getTime()
  if (t < fromMs || t > toMs) return null
  const span = Math.max(1, toMs - fromMs)
  return Math.min(6, Math.floor(((t - fromMs) / span) * 7))
}

export function cumulativeSeries(counts: number[]): number[] {
  let acc = 0
  return counts.map((c) => {
    acc += c
    return acc
  })
}

export function safeRatioDelta(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 1
  return (current - previous) / previous
}
