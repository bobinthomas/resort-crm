import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { ReviewsSettingsPanel } from '@/components/settings/ReviewsSettingsPanel'

export default async function ReviewsSettingsPage() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) redirect('/login')

  const settings = await getTenantSettings(supabase, auth.tenantId)

  return <ReviewsSettingsPanel initialSettings={settings} />
}
