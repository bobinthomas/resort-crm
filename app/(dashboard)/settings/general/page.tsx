import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { GeneralSettingsPanel } from '@/components/settings/GeneralSettingsPanel'

export default async function GeneralSettingsPage() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)

  return <GeneralSettingsPanel initialSettings={settings} />
}
