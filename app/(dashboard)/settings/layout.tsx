import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { canManageUsers } from '@/lib/team-access'
import { SettingsTabs } from '@/components/settings/SettingsTabs'

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()

  if (!canManageUsers(profile?.role)) {
    redirect('/')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Settings</h1>
        <p className="mt-1 text-sm text-ink-2">Branding, WhatsApp &amp; email, room &amp; package list, the website widget, your team, and backups.</p>
      </div>
      <SettingsTabs />
      {children}
    </div>
  )
}
