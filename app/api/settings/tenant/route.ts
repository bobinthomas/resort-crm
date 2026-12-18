import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuthTenant, requireTenantManager } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { getTenantAppSettings, saveTenantAppSettings, type TenantAppSettings } from '@/lib/tenant-settings'
import { MESSAGE_MAX_LENGTH, isValidGoogleReviewUrl } from '@/lib/review-requests'

const EDITABLE_FIELDS = [
  'name',
  'phone',
  'whatsapp_number',
  'digest_email',
  'logo_url',
  'brand_color',
  'tagline',
  'address',
  'website_wa_number',
  'website_tel_number',
  'widget_message_template',
  'reminder_template',
  'confirmation_template',
  'quick_reply_templates',
  'digest_enabled',
  'reminders_enabled',
  'google_review_url',
  'review_request_template',
  'review_nudge_template',
  'review_nudge_after_days',
  'review_close_after_days',
  'reviews_enabled',
] as const

function validateAppPatch(body: Record<string, unknown>): { patch: Partial<TenantAppSettings>; error?: string } {
  const patch: Partial<TenantAppSettings> = {}
  const textKeys: (keyof TenantAppSettings)[] = [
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
  ]
  for (const key of textKeys) {
    if (key in body) patch[key] = String(body[key] ?? '').trim() as never
  }
  if (patch.sender_email && !String(patch.sender_email).includes('@')) {
    return { patch, error: 'Sender email is not a valid address' }
  }
  if ('campaign_daily_cap' in body) {
    const n = Number(body.campaign_daily_cap)
    if (!Number.isInteger(n) || n < 1 || n > 500) return { patch, error: 'Daily cap must be a whole number from 1 to 500' }
    patch.campaign_daily_cap = n
  }
  for (const key of ['campaign_window_start', 'campaign_window_end'] as const) {
    if (key in body) {
      const n = Number(body[key])
      if (!Number.isInteger(n) || n < 0 || n > 24) return { patch, error: 'Send window hours must be 0–24' }
      patch[key] = n
    }
  }
  return { patch }
}

export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  try {
    const settings = await getTenantSettings(supabase, auth.tenantId)
    const app = await getTenantAppSettings(supabase, auth.tenantId)
    return NextResponse.json({ ...settings, app })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Failed to load settings' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const updateData: Record<string, any> = {}
  for (const field of EDITABLE_FIELDS) {
    if (field in body) updateData[field] = body[field]
  }

  const appBody = body.app && typeof body.app === 'object' ? (body.app as Record<string, unknown>) : null
  let appPatch: Partial<TenantAppSettings> = {}
  if (appBody) {
    const validated = validateAppPatch(appBody)
    if (validated.error) return NextResponse.json({ error: validated.error }, { status: 422 })
    appPatch = validated.patch
  }

  if (Object.keys(updateData).length === 0 && Object.keys(appPatch).length === 0) {
    return NextResponse.json({ error: 'No editable fields provided' }, { status: 400 })
  }

  if ('brand_color' in updateData && !/^#[0-9a-fA-F]{6}$/.test(updateData.brand_color || '')) {
    return NextResponse.json({ error: 'brand_color must be a hex value like #0f6a5f' }, { status: 422 })
  }

  if ('google_review_url' in updateData) {
    const url = String(updateData.google_review_url ?? '').trim()
    if (url && !isValidGoogleReviewUrl(url)) {
      return NextResponse.json(
        { error: 'Use the https link from your Google Business Profile (g.page, search.google.com, www.google.com or maps.app.goo.gl)' },
        { status: 422 }
      )
    }
    updateData.google_review_url = url || null
  }
  for (const field of ['review_nudge_after_days', 'review_close_after_days'] as const) {
    if (field in updateData) {
      const n = Number(updateData[field])
      if (!Number.isInteger(n) || n < 1 || n > 30) {
        return NextResponse.json({ error: 'Days must be a whole number from 1 to 30' }, { status: 422 })
      }
      updateData[field] = n
    }
  }
  for (const field of ['review_request_template', 'review_nudge_template'] as const) {
    if (field in updateData) {
      const t = String(updateData[field] ?? '').trim()
      if (!t || t.length > MESSAGE_MAX_LENGTH) {
        return NextResponse.json({ error: `Review messages must be 1 to ${MESSAGE_MAX_LENGTH} characters` }, { status: 422 })
      }
      updateData[field] = t
    }
  }
  if ('reviews_enabled' in updateData) updateData.reviews_enabled = !!updateData.reviews_enabled
  if ('digest_enabled' in updateData) updateData.digest_enabled = !!updateData.digest_enabled
  if ('reminders_enabled' in updateData) updateData.reminders_enabled = !!updateData.reminders_enabled

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabase.from('tenants').update(updateData).eq('id', auth.tenantId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (Object.keys(appPatch).length > 0) {
    await saveTenantAppSettings(auth.tenantId, appPatch)
  }

  const settings = await getTenantSettings(supabase, auth.tenantId)
  const app = await getTenantAppSettings(supabase, auth.tenantId)
  return NextResponse.json({ ...settings, app })
}
