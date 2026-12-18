import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { canManageUsers } from '@/lib/team-access'
import { listTenantTeamMembers, type TenantTeamMember } from '@/lib/team-members'
import { TeamPanel } from '@/components/settings/TeamPanel'

export default async function TeamSettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('tenant_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.tenant_id || !canManageUsers(profile.role)) {
    redirect('/')
  }

  let members: TenantTeamMember[] = []
  let listError: string | null = null
  try {
    members = await listTenantTeamMembers(profile.tenant_id as string)
  } catch (e) {
    listError = e instanceof Error ? e.message : 'Could not load team'
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Team &amp; access</h1>
        <p className="mt-1 text-sm text-ink-2">
          Create logins for sales and front desk staff. Sign-in uses <strong>email</strong> and the password you set
          (same as the login page).
        </p>
      </div>

      {listError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {listError}. Check that the <code className="rounded bg-white/80 px-1">DB</code> D1 binding is configured and
          migrations are applied.
        </div>
      ) : null}

      <TeamPanel initialMembers={members} currentUserId={user.id} />
    </div>
  )
}
