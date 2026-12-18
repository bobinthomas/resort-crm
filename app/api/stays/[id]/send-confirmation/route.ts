import { createClient } from '@/lib/supabase/server'
import { sendWhatsAppPreferTemplate } from '@/lib/whatsapp'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings, renderTemplate } from '@/lib/settings'
import { getTenantAppSettings } from '@/lib/tenant-settings'
import { formatTenantDateTime } from '@/lib/date-range'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function POST(_request: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: stayRow, error: stayErr } = await supabase
    .from('stays')
    .select('id, check_in_date, check_out_date, guest:guests(name, phone)')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (stayErr || !stayRow) {
    return NextResponse.json({ error: 'Stay not found' }, { status: 404 })
  }

  const guest = stayRow.guest as { name?: string; phone?: string } | null
  const phone = guest?.phone
  if (!phone) {
    return NextResponse.json({ error: 'Guest phone missing' }, { status: 400 })
  }

  const settings = await getTenantSettings(supabase, auth.tenantId)
  const app = await getTenantAppSettings(supabase, auth.tenantId)
  const checkIn = stayRow.check_in_date
  const checkOut = stayRow.check_out_date
  const dateRange = `${formatTenantDateTime(`${checkIn}T12:00:00.000Z`, { time: false })}${
    checkOut && checkOut !== checkIn ? ` – ${formatTenantDateTime(`${checkOut}T12:00:00.000Z`, { time: false })}` : ''
  }`
  const name = guest?.name?.trim() || 'there'
  const body = renderTemplate(settings.confirmation_template, { name, tenant_name: settings.name, date_range: dateRange })

  const result = await sendWhatsAppPreferTemplate({
    to: phone,
    templateName: app.wa_template_confirmation || null,
    languageCode: app.whatsapp_language_code || 'en',
    bodyParams: [name, settings.name, dateRange],
    fallbackText: body,
  })
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, sent: false },
      { status: result.error === 'WhatsApp not configured' ? 503 : 502 }
    )
  }

  return NextResponse.json({ sent: true, messageId: result.messageId })
}
