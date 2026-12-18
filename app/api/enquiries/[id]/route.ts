import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const { data, error } = await supabase
    .from('enquiries')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 404 })
  return NextResponse.json(data)
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json()
  const { id } = await params
  const { tenant_id: _t, id: _id, converted_guest_id: _g, ...patch } = body as Record<string, unknown>

  const { data, error } = await supabase
    .from('enquiries')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

/**
 * Delete an enquiry. A reason is required; it is kept in `enquiry_deletions`
 * with a snapshot of the row, since the enquiry's own timeline is deleted with it.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const body = (await request.json().catch(() => ({}))) as { reason?: unknown }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!reason) return NextResponse.json({ error: 'A reason is required to delete an enquiry' }, { status: 400 })

  const { data: enquiry } = await supabase
    .from('enquiries')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!enquiry) return NextResponse.json({ error: 'Enquiry not found' }, { status: 404 })

  const { error: logError } = await supabase.from('enquiry_deletions').insert({
    tenant_id: auth.tenantId,
    enquiry_id: id,
    guest_name: enquiry.guest_name ?? null,
    phone: enquiry.phone ?? null,
    reason,
    enquiry_snapshot: JSON.stringify(enquiry),
    deleted_by: auth.user.id,
    deleted_at: new Date().toISOString(),
  })
  if (logError) return NextResponse.json({ error: logError.message }, { status: 500 })

  const { error } = await supabase.from('enquiries').delete().eq('id', id).eq('tenant_id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
