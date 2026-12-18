import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { NextResponse } from 'next/server'

const STAY_STATUSES = ['confirmed', 'checked_in', 'checked_out', 'cancelled']

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const body = await request.json()
  // tenant_id/id must never be client-writable — the WHERE clause below
  // is the only thing scoping this update to the caller's tenant.
  const { tenant_id: _tenantId, id: _id, ...updateData } = body as Record<string, unknown>

  if (updateData.status !== undefined && !STAY_STATUSES.includes(String(updateData.status))) {
    return NextResponse.json({ error: 'Invalid stay status' }, { status: 400 })
  }

  const { data: existing, error: lookupError } = await supabase
    .from('stays')
    .select('id, tenant_id, check_in_date, check_out_date')
    .eq('id', id)
    .single()

  if (lookupError || !existing || existing.tenant_id !== auth.tenantId) {
    return NextResponse.json({ error: 'Stay not found' }, { status: 404 })
  }

  const nextIn = (updateData.check_in_date ?? existing.check_in_date) as string
  const nextOut = (updateData.check_out_date ?? existing.check_out_date) as string
  if (nextOut < nextIn) {
    return NextResponse.json({ error: 'Check-out must be on or after check-in' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('stays')
    .update({ ...updateData, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
