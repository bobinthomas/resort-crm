import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { WidgetSettingsPanel } from '@/components/settings/WidgetSettingsPanel'

export default async function WidgetSettingsPage() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)

  return <WidgetSettingsPanel initialSettings={settings} />
}
