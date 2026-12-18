import { createClient } from '@/lib/supabase/server'
import { requireTenantManager } from '@/lib/api-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const createBody = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  full_name: z.string().min(1).max(120),
  role: z.enum(['manager', 'sales', 'front_desk']),
})

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = createBody.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  const { email, password, full_name, role } = parsed.data
  const admin = createAdminClient()

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: email.toLowerCase().trim(),
    password,
    email_confirm: true,
  })

  if (createErr) {
    const msg = createErr.message ?? 'Could not create user'
    const status = msg.toLowerCase().includes('already') ? 409 : 400
    return NextResponse.json({ error: msg }, { status })
  }

  const userId = created.user!.id

  const { error: profileErr } = await admin.from('profiles').insert({
    id: userId,
    tenant_id: auth.tenantId,
    role,
    full_name: full_name.trim(),
  })

  if (profileErr) {
    await admin.auth.admin.deleteUser(userId)
    return NextResponse.json({ error: profileErr.message }, { status: 500 })
  }

  return NextResponse.json({ id: userId, email: email.toLowerCase().trim(), full_name, role })
}
