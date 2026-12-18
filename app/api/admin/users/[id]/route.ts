import { createClient } from '@/lib/supabase/server'
import { requireTenantManager } from '@/lib/api-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { UserRole } from '@/types'

const MANAGER_ROLES: UserRole[] = ['manager']

const patchBody = z.object({
  full_name: z.string().min(1).max(120).optional(),
  role: z.enum(['manager', 'sales', 'front_desk']).optional(),
  newPassword: z.string().min(8).optional(),
})

async function countManagers(admin: ReturnType<typeof createAdminClient>, tenantId: string) {
  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .eq('tenant_id', tenantId)
    .in('role', MANAGER_ROLES)
  if (error) throw new Error(error.message)
  return data?.length ?? 0
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const { id: targetId } = await params

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = patchBody.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  const admin = createAdminClient()

  const { data: target, error: tErr } = await admin
    .from('profiles')
    .select('id, role, tenant_id')
    .eq('id', targetId)
    .single()

  if (tErr || !target || target.tenant_id !== auth.tenantId) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const currentRole = target.role as UserRole
  const nextRole = parsed.data.role ?? currentRole

  if (parsed.data.role !== undefined && MANAGER_ROLES.includes(currentRole) && !MANAGER_ROLES.includes(nextRole)) {
    const n = await countManagers(admin, auth.tenantId)
    if (n <= 1) {
      return NextResponse.json(
        { error: 'Cannot remove the last manager. Promote another user first.' },
        { status: 400 }
      )
    }
  }

  if (targetId === auth.user.id && parsed.data.role !== undefined && !MANAGER_ROLES.includes(nextRole)) {
    const n = await countManagers(admin, auth.tenantId)
    if (n <= 1) {
      return NextResponse.json({ error: 'You are the only manager for this property.' }, { status: 400 })
    }
  }

  const profileUpdate: Record<string, unknown> = {}
  if (parsed.data.full_name !== undefined) profileUpdate.full_name = parsed.data.full_name.trim()
  if (parsed.data.role !== undefined) profileUpdate.role = parsed.data.role

  if (Object.keys(profileUpdate).length > 0) {
    const { error: uErr } = await admin.from('profiles').update(profileUpdate).eq('id', targetId)
    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 })
  }

  if (parsed.data.newPassword) {
    const { error: pwErr } = await admin.auth.admin.updateUserById(targetId, {
      password: parsed.data.newPassword,
    })
    if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const { id: targetId } = await params

  if (targetId === auth.user.id) {
    return NextResponse.json({ error: 'You cannot delete your own account.' }, { status: 400 })
  }

  const admin = createAdminClient()

  const { data: target, error: tErr } = await admin
    .from('profiles')
    .select('id, role, tenant_id')
    .eq('id', targetId)
    .single()

  if (tErr || !target || target.tenant_id !== auth.tenantId) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const targetRole = target.role as UserRole
  if (MANAGER_ROLES.includes(targetRole)) {
    const n = await countManagers(admin, auth.tenantId)
    if (n <= 1) {
      return NextResponse.json({ error: 'Cannot delete the last manager.' }, { status: 400 })
    }
  }

  const { error: delErr } = await admin.auth.admin.deleteUser(targetId)
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 })

  return new NextResponse(null, { status: 204 })
}
