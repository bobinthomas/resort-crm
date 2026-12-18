/**
 * The clinic runs on India Standard Time (UTC+5:30, no daylight saving).
 * Calendar days in filters, and "which day did this enquiry come in", are IST
 * days. Computed explicitly rather than from the runtime's zone: the Worker
 * runs in UTC, where a day would start at 5:30 AM IST and put early-morning
 * enquiries on the day before.
 */
export const TENANT_UTC_OFFSET = '+05:30'
const CLINIC_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** ISO instant of 00:00 IST on a yyyy-MM-dd date — for filtering timestamp columns. */
export function startOfTenantDay(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00.000${TENANT_UTC_OFFSET}`).toISOString()
}

/** ISO instant of 23:59:59.999 IST on a yyyy-MM-dd date. */
export function endOfTenantDay(dateStr: string): string {
  return new Date(`${dateStr}T23:59:59.999${TENANT_UTC_OFFSET}`).toISOString()
}

export function isYyyyMmDd(s: string | undefined): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
}

function toMs(instant: Date | number | string): number {
  if (typeof instant === 'number') return instant
  if (typeof instant === 'string') return new Date(instant).getTime()
  return instant.getTime()
}

/** IST calendar date (yyyy-MM-dd) of an instant; defaults to now. */
export function tenantDateOf(instant: Date | number | string = Date.now()): string {
  return new Date(toMs(instant) + CLINIC_OFFSET_MS).toISOString().slice(0, 10)
}

/** IST wall-clock time (HH:mm) of an instant. */
export function tenantTimeOf(instant: Date | number | string): string {
  return new Date(toMs(instant) + CLINIC_OFFSET_MS).toISOString().slice(11, 16)
}

/** Shift a yyyy-MM-dd date by whole calendar days. */
export function addDaysToDateStr(dateStr: string, days: number): string {
  return new Date(Date.parse(`${dateStr}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Inclusive day count between two yyyy-MM-dd dates (same day = 1). */
export function daysInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS) + 1
}

/** "16 Sep 2026, 10:26 AM" in IST. Drop the year or the time with the options. */
export function formatTenantDateTime(
  instant: Date | number | string,
  { year = true, time = true }: { year?: boolean; time?: boolean } = {}
): string {
  const [y, m, d] = tenantDateOf(instant).split('-').map(Number)
  let out = `${d} ${MONTHS[m - 1]}${year ? ` ${y}` : ''}`
  if (time) {
    const [hh, mm] = tenantTimeOf(instant).split(':').map(Number)
    out += `, ${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`
  }
  return out
}

/** A backdated enquiry with no time given sits at midday, safely inside its day. */
const DEFAULT_LEAD_TIME = '12:00'

/**
 * Turn the "enquiry came in on" date + optional time (both IST) into the stored
 * instant. No time on today's date means "just now"; on an earlier date it
 * means midday. Future dates/times are rejected.
 */
export function enquiryDateInputToIso(
  date: string,
  time: string,
  now: number = Date.now()
): { iso: string } | { error: string } {
  if (!isYyyyMmDd(date)) return { error: 'Pick the date the enquiry came in' }
  const today = tenantDateOf(now)
  if (date > today) return { error: "Enquiry date can't be in the future" }

  if (!time) {
    if (date === today) return { iso: new Date(now).toISOString() }
    time = DEFAULT_LEAD_TIME
  }
  if (!/^\d{2}:\d{2}$/.test(time)) return { error: 'Enter the time as HH:MM' }

  const ms = Date.parse(`${date}T${time}:00.000${TENANT_UTC_OFFSET}`)
  if (Number.isNaN(ms)) return { error: 'Pick the date the enquiry came in' }
  if (ms > now) return { error: "Enquiry time can't be in the future" }
  return { iso: new Date(ms).toISOString() }
}

/**
 * Compact age for list rows: "Just now", "12m ago", "15h ago", "Yesterday",
 * "5d ago", then a date ("3 Sep", or "3 Sep 2025" in another year). Under a
 * day old it counts hours; past that it counts IST calendar days.
 */
export function shortTimeAgo(instant: Date | number | string, now: number = Date.now()): string {
  const ms = toMs(instant)
  const diff = now - ms
  if (diff < 60_000) return 'Just now'
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < DAY_MS) return `${Math.floor(diff / (60 * 60_000))}h ago`

  const days = daysInclusive(tenantDateOf(ms), tenantDateOf(now)) - 1
  if (days <= 1) return 'Yesterday'
  if (days < 7) return `${days}d ago`
  return formatTenantDateTime(ms, { time: false, year: tenantDateOf(ms).slice(0, 4) !== tenantDateOf(now).slice(0, 4) })
}
