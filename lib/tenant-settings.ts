import { getCloudflareContext } from '@opennextjs/cloudflare'

/**
 * Per-tenant app settings that used to be hardcoded or in env vars.
 * Stored as key/value rows in `tenant_settings`. Secrets (WhatsApp token,
 * Resend key, OpenAI key) are NOT stored here — they stay Worker secrets.
 */
export type TenantAppSettings = {
  business_name: string
  sender_email: string
  sender_name: string
  app_url: string
  whatsapp_language_code: string
  /** Meta-approved WhatsApp template names. Empty = plain text fallback. */
  wa_template_reminder: string
  wa_template_confirmation: string
  wa_template_review: string
  wa_template_review_nudge: string
  wa_template_campaign_default: string
  /** Hard cap per tenant per day across all channels (user setting: 30). */
  campaign_daily_cap: number
  /** Campaign send window, IST hours [start, end). */
  campaign_window_start: number
  campaign_window_end: number
}

export const TENANT_SETTING_KEYS: (keyof TenantAppSettings)[] = [
  'business_name',
  'sender_email',
  'sender_name',
  'app_url',
  'whatsapp_language_code',
  'wa_template_reminder',
  'wa_template_confirmation',
  'wa_template_review',
  'wa_template_review_nudge',
  'wa_template_campaign_default',
  'campaign_daily_cap',
  'campaign_window_start',
  'campaign_window_end',
]

export const DEFAULT_APP_SETTINGS: TenantAppSettings = {
  business_name: '',
  sender_email: '',
  sender_name: '',
  app_url: process.env.NEXT_PUBLIC_APP_URL || '',
  whatsapp_language_code: 'en',
  wa_template_reminder: '',
  wa_template_confirmation: '',
  wa_template_review: '',
  wa_template_review_nudge: '',
  wa_template_campaign_default: '',
  campaign_daily_cap: 30,
  campaign_window_start: 9,
  campaign_window_end: 20,
}

function parseSettingValue<K extends keyof TenantAppSettings>(key: K, raw: unknown): TenantAppSettings[K] {
  const fallback = DEFAULT_APP_SETTINGS[key]
  if (raw === null || raw === undefined) return fallback
  if (typeof fallback === 'number') {
    const n = Number(raw)
    return (Number.isFinite(n) ? n : fallback) as TenantAppSettings[K]
  }
  return String(raw) as TenantAppSettings[K]
}

export function toTenantAppSettings(rows: { key: string; value: string | null }[] | null | undefined): TenantAppSettings {
  const out = { ...DEFAULT_APP_SETTINGS }
  for (const row of rows ?? []) {
    if ((TENANT_SETTING_KEYS as string[]).includes(row.key)) {
      const key = row.key as keyof TenantAppSettings
      // @ts-expect-error narrow assignment across union
      out[key] = parseSettingValue(key, row.value)
    }
  }
  return out
}

/** Read settings via the D1 shim client (works for authenticated tenant scope). */
export async function getTenantAppSettings(client: any, tenantId: string): Promise<TenantAppSettings> {
  const { data, error } = await client
    .from('tenant_settings')
    .select('key, value')
    .eq('tenant_id', tenantId)
  if (error) {
    console.error('[tenant-settings] read failed', error.message)
    return { ...DEFAULT_APP_SETTINGS }
  }
  return toTenantAppSettings(data as { key: string; value: string | null }[])
}

/** Read settings with the admin client (webhooks/cron). */
export async function getTenantAppSettingsAdmin(admin: any, tenantId: string): Promise<TenantAppSettings> {
  return getTenantAppSettings(admin, tenantId)
}

/** Upsert settings rows for a tenant (manager API). */
export async function saveTenantAppSettings(
  tenantId: string,
  patch: Partial<Record<keyof TenantAppSettings, unknown>>
): Promise<void> {
  const db = getCloudflareContext().env.DB as any
  const now = new Date().toISOString()
  for (const key of TENANT_SETTING_KEYS) {
    if (!(key in patch)) continue
    const raw = patch[key]
    let value: string
    if (key === 'campaign_daily_cap' || key === 'campaign_window_start' || key === 'campaign_window_end') {
      value = String(Number(raw))
    } else {
      value = String(raw ?? '').trim()
    }
    await db
      .prepare(
        `INSERT INTO tenant_settings (tenant_id, key, value, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(tenant_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(tenantId, key, value, now)
      .run()
  }
}
