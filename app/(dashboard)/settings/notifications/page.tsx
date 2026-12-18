import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { NotificationsSettingsPanel } from '@/components/settings/NotificationsSettingsPanel'

export default async function NotificationsSettingsPage() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)

  return <NotificationsSettingsPanel initialSettings={settings} />
}
