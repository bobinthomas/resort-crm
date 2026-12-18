import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/types'

export type TenantTeamMember = {
  id: string
  email: string
  full_name: string
  role: UserRole
  created_at: string
}

/** Lists profiles for a tenant merged with auth emails (service role; server-only). */
export async function listTenantTeamMembers(tenantId: string): Promise<TenantTeamMember[]> {
  const admin = createAdminClient()

  const { data: profiles, error: pErr } = await admin
    .from('profiles')
    .select('id, full_name, role, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: true })
  if (pErr) throw new Error(pErr.message)

  const rows: any[] = profiles ?? []
  if (rows.length === 0) return []

  const { data: authData, error: aErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (aErr) throw new Error(aErr.message)

  const emailById = new Map<string, string>()
  for (const u of authData.users) {
    emailById.set(u.id, u.email ?? '—')
  }

  return rows.map((r) => ({
    id: r.id as string,
    email: emailById.get(r.id as string) ?? '—',
    full_name: r.full_name as string,
    role: r.role as UserRole,
    created_at: r.created_at as string,
  }))
}
