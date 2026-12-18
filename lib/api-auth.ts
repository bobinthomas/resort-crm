import { NextResponse } from 'next/server'
import { canManageUsers } from '@/lib/team-access'
import type { UserRole } from '@/types'

export type AuthUser = {
  id: string
  email?: string
  user_metadata?: { tenant_id?: string; role?: UserRole }
}

type ServerSupabase = any

export type AuthTenantResult =
  | { ok: true; user: AuthUser; tenantId: string }
  | { ok: false; response: NextResponse }

export type AuthTenantManagerResult =
  | { ok: true; user: AuthUser; tenantId: string; managerRole: UserRole }
  | { ok: false; response: NextResponse }

/** Every API route must verify the session and resolve tenant_id from the profile. */
export async function requireAuthTenant(supabase: ServerSupabase): Promise<AuthTenantResult> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('tenant_id')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.tenant_id) {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  return { ok: true, user, tenantId: profile.tenant_id as string }
}

/** Manager only: may create/edit staff accounts and tenant settings. */
export async function requireTenantManager(supabase: ServerSupabase): Promise<AuthTenantManagerResult> {
  const base = await requireAuthTenant(supabase)
  if (!base.ok) return base

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', base.user.id)
    .single()

  if (profileError || !canManageUsers(profile?.role as UserRole | undefined)) {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  return {
    ok: true,
    user: base.user,
    tenantId: base.tenantId,
    managerRole: profile!.role as UserRole,
  }
}

/** Any of the given roles. */
export async function requireTenantRole(
  supabase: ServerSupabase,
  roles: UserRole[]
): Promise<{ ok: true; user: AuthUser; tenantId: string; role: UserRole } | { ok: false; response: NextResponse }> {
  const base = await requireAuthTenant(supabase)
  if (!base.ok) return base

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', base.user.id)
    .single()

  const role = profile?.role as UserRole | undefined
  if (!role || !roles.includes(role)) {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { ok: true, user: base.user, tenantId: base.tenantId, role }
}
