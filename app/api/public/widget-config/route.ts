import { NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { toTenantSettings } from '@/lib/settings'

/**
 * Read-only, unauthenticated config for the website's floating enquiry widget.
 */
export async function GET() {
  const supabase = createAdminClient()
  const { data: tenants } = await supabase.from('tenants').select('*').limit(1)
  const row = tenants?.[0]
  if (!row) {
    return NextResponse.json({ error: 'Not configured' }, { status: 404 })
  }

  const settings = toTenantSettings(row)
  const { data: packages } = await supabase
    .from('rooms_packages')
    .select('name')
    .eq('tenant_id', row.id)
    .eq('active', true)
    .order('name', { ascending: true })

  return NextResponse.json(
    {
      wa_number: settings.website_wa_number,
      tel_number: settings.website_tel_number,
      brand_color: settings.brand_color,
      message_template: settings.widget_message_template,
      interests: (packages ?? []).map((p: any) => p.name),
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } }
  )
}
