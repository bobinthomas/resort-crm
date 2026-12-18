import { ENQUIRY_SOURCES } from '@/lib/utils'
import type { EnquirySource, EnquiryStatus, GuestType } from '@/types'
import { enquiryDateInputToIso } from '@/lib/date-range'
import { normalizePhoneForStorage } from '@/lib/guest-match'

/** Flatten Excel/JSON row keys to snake_case for lookup */
export function flattenRowKeys(row: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(row)) {
    if (k === '__rowNum__') continue
    const key = String(k)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
    out[key] = v === null || v === undefined ? '' : String(v).trim()
  }
  return out
}

function matchSource(raw: string): EnquirySource {
  const s = raw.trim()
  if (!s) return 'Others'
  const hit = ENQUIRY_SOURCES.find((l) => l.toLowerCase() === s.toLowerCase())
  return hit ?? 'Others'
}

const STATUS_MAP: Record<string, EnquiryStatus> = {
  new: 'new',
  contacted: 'contacted',
  called: 'contacted',
  interested: 'interested',
  follow_up: 'follow_up',
  'follow up': 'follow_up',
  'follow-up': 'follow_up',
  converted: 'converted',
  booked: 'converted',
  lost: 'lost',
  'not interested': 'lost',
  not_interested: 'lost',
}

function matchStatus(raw: string): EnquiryStatus {
  const s = raw.trim().toLowerCase()
  if (!s) return 'new'
  return STATUS_MAP[s] ?? 'new'
}

const pad2 = (n: number | string) => String(n).padStart(2, '0')

function parseDateCell(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return undefined
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  const dayFirst = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/)
  let date: string | undefined
  if (iso) date = `${iso[1]}-${pad2(iso[2])}-${pad2(iso[3])}`
  else if (dayFirst) {
    const year = dayFirst[3].length === 2 ? `20${dayFirst[3]}` : dayFirst[3]
    date = `${year}-${pad2(dayFirst[2])}-${pad2(dayFirst[1])}`
  }
  if (!date) return undefined
  const parsed = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return undefined
  return date
}

function parseBoolCell(raw: string): boolean | undefined {
  const v = raw.trim().toLowerCase()
  if (!v) return undefined
  if (['1', 'true', 'yes', 'y', 'opt in', 'opted in', 'opted_in'].includes(v)) return true
  if (['0', 'false', 'no', 'n', 'opt out', 'opted out', 'opted_out'].includes(v)) return false
  return undefined
}

/** Parse a spreadsheet's enquiry date into a stored instant (IST wall-clock). */
export function parseImportEnquiryDate(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return undefined

  let date: string | undefined
  let rest = ''
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(.*)$/)
  const dayFirst = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)(.*)$/)
  if (iso) {
    date = `${iso[1]}-${pad2(iso[2])}-${pad2(iso[3])}`
    rest = iso[4]
  } else if (dayFirst) {
    const year = dayFirst[3].length === 2 ? `20${dayFirst[3]}` : dayFirst[3]
    date = `${year}-${pad2(dayFirst[2])}-${pad2(dayFirst[1])}`
    rest = dayFirst[4]
  }
  if (!date) return undefined
  const parsed = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return undefined

  let time = ''
  const t = rest.match(/(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(am|pm)?/i)
  if (t) {
    let hours = Number(t[1])
    const meridiem = t[3]?.toLowerCase()
    if (meridiem === 'pm' && hours < 12) hours += 12
    if (meridiem === 'am' && hours === 12) hours = 0
    if (hours < 24 && !(hours === 0 && t[2] === '00' && !meridiem)) time = `${pad2(hours)}:${t[2]}`
  }

  const result = enquiryDateInputToIso(date, time)
  return 'iso' in result ? result.iso : undefined
}

const GUEST_TYPES: GuestType[] = ['couple', 'family', 'corporate', 'event']

function matchGuestType(raw: string): GuestType | undefined {
  const v = raw.trim().toLowerCase()
  return GUEST_TYPES.find((t) => t === v)
}

export function normalizeEnquiryImportRow(row: Record<string, unknown>) {
  const f = flattenRowKeys(row)
  const guest_name =
    f['guest_name'] || f['name'] || f['enquiry_name'] || f['guest'] || f['full_name'] || ''
  const phone = normalizePhoneForStorage(f['phone'] || f['mobile'] || f['contact'] || f['whatsapp'] || '')
  const source = matchSource(f['source'] || '')
  const status = matchStatus(f['status'] || '')
  const notes = f['notes'] || f['remarks'] || f['comment'] || ''
  const lost_reason = f['lost_reason'] || f['lost reason'] || ''
  const room_or_package_interest =
    f['room_or_package_interest'] || f['room_or_package'] || f['room'] || f['package'] || f['interest'] || ''
  const check_in_date = parseDateCell(f['check_in_date'] || f['check_in'] || f['checkin'] || '')
  const check_out_date = parseDateCell(f['check_out_date'] || f['check_out'] || f['checkout'] || '')
  const party_size_raw = f['party_size'] || f['guests'] || f['pax'] || ''
  const party_size = Number.parseInt(party_size_raw, 10)
  const received_at = parseImportEnquiryDate(
    f['enquiry_date'] || f['date'] || f['received_at'] || f['inquiry_date'] || f['date_added'] || f['created_at'] || f['created'] || ''
  )

  return {
    guest_name,
    phone,
    source,
    status,
    notes: notes || undefined,
    lost_reason: lost_reason || undefined,
    room_or_package_interest: room_or_package_interest || undefined,
    check_in_date,
    check_out_date,
    party_size: Number.isFinite(party_size) && party_size > 0 ? party_size : undefined,
    received_at,
  }
}

export function normalizeGuestImportRow(row: Record<string, unknown>) {
  const f = flattenRowKeys(row)
  const name = f['name'] || f['guest_name'] || f['full_name'] || f['guest'] || ''
  const phone = normalizePhoneForStorage(f['phone'] || f['mobile'] || f['contact'] || f['whatsapp'] || '')
  const email = f['email'] || f['e-mail'] || f['e_mail'] || ''
  const source = matchSource(f['source'] || '')
  const notes = f['notes'] || f['remarks'] || ''
  const guest_type = matchGuestType(f['guest_type'] || f['type'] || '')
  const tags = (f['tags'] || f['tag'] || '')
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const preferred = (f['preferred_channel'] || '').toLowerCase()
  const preferred_channel = ['whatsapp', 'email', 'phone'].includes(preferred) ? (preferred as 'whatsapp' | 'email' | 'phone') : undefined
  const wa = parseBoolCell(f['whatsapp_opt_in'] || f['whatsapp_optin'] || f['whatsapp'] || '')
  const em = parseBoolCell(f['email_opt_in'] || f['email_optin'] || f['email_consent'] || '')

  return {
    name,
    phone,
    email: email || undefined,
    source,
    notes: notes || undefined,
    guest_type,
    tags,
    preferred_channel,
    whatsapp_opt_in: wa,
    email_opt_in: em,
    birthday: parseDateCell(f['birthday'] || f['dob'] || '') || undefined,
    anniversary: parseDateCell(f['anniversary'] || '') || undefined,
  }
}
