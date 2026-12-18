import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { getTenantAppSettings } from '@/lib/tenant-settings'
import { WhatsAppSettingsPanel } from '@/components/settings/WhatsAppSettingsPanel'

export default async function WhatsAppSettingsPage() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)
  const app = await getTenantAppSettings(supabase, auth.tenantId)

  return <WhatsAppSettingsPanel initialSettings={{ ...settings, app }} />
}
