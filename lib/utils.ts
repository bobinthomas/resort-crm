import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { EnquirySource, EnquiryStatus, StayStatus, GuestType, PreferredChannel } from '@/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Parse a timestamp read back from the database as UTC. D1/SQLite's
 * `CURRENT_TIMESTAMP` default writes `'YYYY-MM-DD HH:MM:SS'` — valid UTC,
 * but with no timezone marker, so `new Date()` parses it as local time.
 */
export function parseDbDate(ts: string): Date {
  return new Date(/Z$|[+-]\d\d:\d\d$/.test(ts) ? ts : `${ts.replace(' ', 'T')}Z`)
}

/** When an enquiry actually came in. Falls back to created_at. */
export function enquiryReceivedAt(enquiry: { received_at?: string | null; created_at: string }): string {
  return enquiry.received_at || enquiry.created_at
}

/** E.164 for India (+91XXXXXXXXXX). */
export function normalizeIndianPhone(phone: string): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`
  if (phone.trim().startsWith('+')) return `+${digits}`
  return `+91${digits.slice(-10)}`
}

export const normalizeE164 = normalizeIndianPhone

export const ENQUIRY_SOURCES: EnquirySource[] = [
  'WOM',
  'Google',
  'Instagram',
  'Walk-in',
  'Travel Portal',
  'OTA',
  'Referral',
  'Campaign',
  'Others',
  'WhatsApp',
  'Website WhatsApp',
  'Website Call',
  'Website Form',
]

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  follow_up: 'Follow up',
  converted: 'Converted',
  lost: 'Lost',
}

export const STAY_STATUS_LABELS: Record<StayStatus, string> = {
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  checked_out: 'Checked out',
  cancelled: 'Cancelled',
}

export const GUEST_TYPE_LABELS: Record<GuestType, string> = {
  couple: 'Couple',
  family: 'Family',
  corporate: 'Corporate',
  event: 'Event',
}

export const PREFERRED_CHANNEL_LABELS: Record<PreferredChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  phone: 'Phone',
}

/** Backwards-compatible aliases used by older components. */
export const LEAD_SOURCES = ENQUIRY_SOURCES
export const LEAD_STATUS_LABELS = ENQUIRY_STATUS_LABELS
export const APPOINTMENT_STATUS_LABELS = STAY_STATUS_LABELS

export const SOURCE_INSIGHTS: Record<EnquirySource, string> = {
  WOM: '⭐ Best source — nurture referrals',
  Google: '📈 High intent — keep the listing fresh',
  Instagram: '⚠️ Low conversion — review creative',
  'Walk-in': '✅ Strong closer',
  'Travel Portal': '🌐 Travel portal enquiries',
  OTA: '🛎️ OTA bookings',
  Referral: '🤝 Guest referrals',
  Campaign: '📣 Campaign reply or follow-up',
  Others: '🔍 Track better',
  WhatsApp: '💬 Inbound chat — respond fast',
  'Website WhatsApp': '🌐 Live website enquiry — high priority',
  'Website Call': '📞 Website call click',
  'Website Form': '📝 Website enquiry form — respond fast',
}

/** Enquiries entered without a number store an empty phone. */
export function hasPhone(phone: string | null | undefined): boolean {
  return String(phone ?? '').replace(/\D/g, '').length > 0
}

/** Validate a phone typed into an enquiry form. Optional +91 / 0 prefix accepted. */
export function validateEnquiryPhone(raw: string, noNumber: boolean): { phone: string } | { error: string } {
  if (noNumber) return { phone: '' }
  let digits = raw.replace(/\D/g, '')
  if (!digits) return { error: 'Enter a phone number, or choose "No number given"' }
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length !== 10) return { error: 'Phone number must be 10 digits' }
  if (!/^[6-9]/.test(digits)) return { error: 'Enter a valid mobile number (starts with 6, 7, 8 or 9)' }
  return { phone: `+91${digits}` }
}

/** Backwards-compatible alias used by older components. */
export const validateLeadPhone = validateEnquiryPhone

export function getWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeIndianPhone(phone)
  const cleaned = normalized.replace(/\D/g, '')
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`
}

export function formatIndianPhone(phone: string): string {
  const normalized = normalizeIndianPhone(phone)
  const digits = normalized.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
  }
  return phone
}

/** Marketing/transactional consent checks (shared by UI, segments, sender). */
export function isWhatsAppReachable(guest: {
  phone?: string | null
  whatsapp_opt_in?: boolean | number | null
  unsubscribed_at?: string | null
}): boolean {
  return !!guest.whatsapp_opt_in && !guest.unsubscribed_at && hasPhone(guest.phone)
}

export function isEmailReachable(guest: {
  email?: string | null
  email_opt_in?: boolean | number | null
  unsubscribed_at?: string | null
}): boolean {
  return !!guest.email_opt_in && !guest.unsubscribed_at && !!guest.email && guest.email.includes('@')
}

export function titleCaseName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!/^[\p{L}\-'.]+$/u.test(word)) return word
      const lower = word.toLowerCase()
      const upper = word.toUpperCase()
      const shouted = word === upper && word !== lower && word.length > 2
      if (word !== lower && !shouted) return word
      return lower.replace(/(^|[-'.])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
    })
    .join(' ')
}

export function displayName(name: string | null | undefined, fallback = 'Unnamed'): string {
  const trimmed = name?.trim()
  return trimmed ? trimmed : fallback
}
