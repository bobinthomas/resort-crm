export type QuickReplyTemplate = { id: string; label: string; body: string }

export type TenantSettings = {
  id: string
  name: string
  phone: string | null
  whatsapp_number: string | null
  digest_email: string | null
  logo_url: string | null
  brand_color: string
  tagline: string | null
  address: string | null
  website_wa_number: string | null
  website_tel_number: string | null
  widget_message_template: string
  reminder_template: string
  confirmation_template: string
  quick_reply_templates: QuickReplyTemplate[]
  digest_enabled: boolean
  reminders_enabled: boolean
  google_review_url: string | null
  review_request_template: string
  review_nudge_template: string
  review_nudge_after_days: number
  review_close_after_days: number
  reviews_enabled: boolean
}

export const DEFAULT_BRAND_COLOR = '#0f6a5f'

export const DEFAULT_WIDGET_MESSAGE_TEMPLATE = "Hi, I'm {name}. I'd like to enquire about {interest}."
export const DEFAULT_REMINDER_TEMPLATE =
  'Hi {name}, a quick reminder from {tenant_name}: your stay starts on {date}. We look forward to hosting you!'
export const DEFAULT_CONFIRMATION_TEMPLATE =
  'Hi {name}, your stay at {tenant_name} is confirmed for {date_range}. Reply here if you need to make a change.'

export const DEFAULT_REVIEW_REQUEST_TEMPLATE =
  'Hi {name}, thank you for staying with {tenant_name}. If you have a minute, a Google review would really help other guests find us: {review_link}'
export const DEFAULT_REVIEW_NUDGE_TEMPLATE =
  'Hi {name}, a gentle reminder from {tenant_name}. If you get a moment, we would be grateful for a quick Google review: {review_link} Thank you!'
export const DEFAULT_REVIEW_NUDGE_AFTER_DAYS = 5
export const DEFAULT_REVIEW_CLOSE_AFTER_DAYS = 7

function dayCount(raw: unknown, fallback: number): number {
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : fallback
}

export const DEFAULT_QUICK_REPLY_TEMPLATES: QuickReplyTemplate[] = [
  { id: 'follow-up', label: 'Gentle follow-up', body: 'Hi {name}, just following up from {tenant_name}. Can we help with your stay enquiry?' },
  { id: 'availability', label: 'Availability', body: 'Hi {name}, we have a few dates open this season. Reply and we will hold them for you.' },
  { id: 'reminder', label: 'Reminder', body: 'Hi {name}, a quick reminder from {tenant_name}. Let us know if you have any questions.' },
]

function parseJsonArray<T>(raw: unknown, fallback: T[]): T[] {
  if (Array.isArray(raw)) return raw as T[]
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed as T[]
    } catch {
      // fall through to fallback
    }
  }
  return fallback
}

/** Normalizes a raw `tenants` row (D1 returns JSON columns as strings) into typed settings. */
export function toTenantSettings(row: any): TenantSettings {
  return {
    id: row.id,
    name: row.name || 'Resort',
    phone: row.phone ?? null,
    whatsapp_number: row.whatsapp_number ?? null,
    digest_email: row.digest_email ?? null,
    logo_url: row.logo_url ?? null,
    brand_color: row.brand_color || DEFAULT_BRAND_COLOR,
    tagline: row.tagline ?? null,
    address: row.address ?? null,
    website_wa_number: row.website_wa_number ?? null,
    website_tel_number: row.website_tel_number ?? null,
    widget_message_template: row.widget_message_template || DEFAULT_WIDGET_MESSAGE_TEMPLATE,
    reminder_template: row.reminder_template || DEFAULT_REMINDER_TEMPLATE,
    confirmation_template: row.confirmation_template || DEFAULT_CONFIRMATION_TEMPLATE,
    quick_reply_templates: parseJsonArray<QuickReplyTemplate>(row.quick_reply_templates, DEFAULT_QUICK_REPLY_TEMPLATES),
    digest_enabled: row.digest_enabled === undefined || row.digest_enabled === null ? true : !!row.digest_enabled,
    reminders_enabled: row.reminders_enabled === undefined || row.reminders_enabled === null ? true : !!row.reminders_enabled,
    google_review_url: row.google_review_url || null,
    review_request_template: row.review_request_template || DEFAULT_REVIEW_REQUEST_TEMPLATE,
    review_nudge_template: row.review_nudge_template || DEFAULT_REVIEW_NUDGE_TEMPLATE,
    review_nudge_after_days: dayCount(row.review_nudge_after_days, DEFAULT_REVIEW_NUDGE_AFTER_DAYS),
    review_close_after_days: dayCount(row.review_close_after_days, DEFAULT_REVIEW_CLOSE_AFTER_DAYS),
    reviews_enabled: row.reviews_enabled === undefined || row.reviews_enabled === null ? true : !!row.reviews_enabled,
  }
}

export function firstName(name: string | null | undefined): string {
  const t = String(name ?? '').trim()
  return t ? t.split(/\s+/)[0] : 'there'
}

/** Fills `{placeholder}` tokens in a message template. Unknown placeholders are left as-is. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? vars[key] : match))
}

export async function getTenantSettings(supabase: any, tenantId: string): Promise<TenantSettings> {
  const { data, error } = await supabase.from('tenants').select('*').eq('id', tenantId).single()
  if (error || !data) {
    throw new Error(error?.message || 'Tenant not found')
  }
  return toTenantSettings(data)
}
