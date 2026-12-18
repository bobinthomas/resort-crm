import { createAdminClient } from '@/lib/supabase/admin'
import { sendWhatsAppPreferTemplate } from '@/lib/whatsapp'
import { NextResponse } from 'next/server'
import { renderTemplate } from '@/lib/settings'
import { getTenantAppSettings } from '@/lib/tenant-settings'
import { addDaysToDateStr, tenantDateOf, tenantTimeOf, formatTenantDateTime } from '@/lib/date-range'

export const dynamic = 'force-dynamic'

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = request.headers.get('authorization')
  if (auth === `Bearer ${secret}`) return true
  const { searchParams } = new URL(request.url)
  return searchParams.get('secret') === secret
}

/**
 * Stay reminders — every 10 minutes.
 * - Day-before reminder: check-in tomorrow, any time from 9:00 IST.
 * - Day-of reminder: check-in today, from the send window start.
 * Uses the approved WhatsApp template configured in tenant settings, else
 * plain text inside the 24-hour service window.
 */
export async function GET(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    console.error('[cron/reminders]', e)
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 503 })
  }

  const nowMs = Date.now()
  const today = tenantDateOf(nowMs)
  const tomorrow = addDaysToDateStr(today, 1)
  const hour = Number(tenantTimeOf(nowMs).slice(0, 2))
  const sent: string[] = []

  const { data: tenants } = await admin.from('tenants').select('id, name, reminders_enabled')
  for (const tenant of tenants ?? []) {
    if (tenant.reminders_enabled === false) continue
    const settings = await getTenantAppSettings(admin, tenant.id)
    if (hour < (settings.campaign_window_start ?? 9)) continue

    const tenantName = tenant.name || 'us'

    const sendReminder = async (row: any, flag: 'reminder_day_before_sent' | 'reminder_day_of_sent', label: string) => {
      const guest = row.guest as { name?: string; phone?: string } | null
      if (!guest?.phone) return
      const name = guest.name?.trim() || 'there'
      const dateLabel = formatTenantDateTime(`${row.check_in_date}T12:00:00.000Z`, { time: false, year: false })
      const body = renderTemplate(
        `Hi {name}, a quick reminder from {tenant_name}: your stay starts on {date}. We look forward to hosting you!`,
        { name, tenant_name: tenantName, date: dateLabel }
      )
      const r = await sendWhatsAppPreferTemplate({
        to: guest.phone,
        templateName: settings.wa_template_reminder || null,
        languageCode: settings.whatsapp_language_code || 'en',
        bodyParams: [name, tenantName, dateLabel],
        fallbackText: body,
      })
      if (r.ok) {
        await admin
          .from('stays')
          .update({ [flag]: true })
          .eq('id', row.id)
        sent.push(`${label}:${row.id}`)
      }
    }

    const { data: dayBefore } = await admin
      .from('stays')
      .select('id, check_in_date, reminder_day_before_sent, guest:guests(name, phone)')
      .eq('tenant_id', tenant.id)
      .eq('status', 'confirmed')
      .eq('check_in_date', tomorrow)
      .eq('reminder_day_before_sent', false)
    for (const row of dayBefore ?? []) {
      await sendReminder(row, 'reminder_day_before_sent', 'day-before')
    }

    if (hour >= (settings.campaign_window_end ?? 20)) continue
    const { data: dayOf } = await admin
      .from('stays')
      .select('id, check_in_date, reminder_day_of_sent, guest:guests(name, phone)')
      .eq('tenant_id', tenant.id)
      .eq('status', 'confirmed')
      .eq('check_in_date', today)
      .eq('reminder_day_of_sent', false)
    for (const row of dayOf ?? []) {
      await sendReminder(row, 'reminder_day_of_sent', 'day-of')
    }
  }

  return NextResponse.json({ ok: true, sent })
}
