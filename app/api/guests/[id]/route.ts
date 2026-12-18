import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { normalizeIndianPhone } from '@/lib/utils'
import { getD1, getGuestTagNames, setGuestTags } from '@/lib/guest-tags'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const { data, error } = await supabase
    .from('guests')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: error?.message || 'Guest not found' }, { status: 404 })
  }
  const tags = await getGuestTagNames(getD1(), auth.tenantId, id)
  return NextResponse.json({ ...data, tags })
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const body = await request.json()
  const { tenant_id: _t, id: _id, tags, ...patch } = body as Record<string, unknown>

  if (typeof patch.phone === 'string' && patch.phone) {
    patch.phone = normalizeIndianPhone(patch.phone)
  }

  const nowIso = new Date().toISOString()
  // Maintain consent timestamps when the flags change.
  if ('whatsapp_opt_in' in patch) {
    const on = patch.whatsapp_opt_in === true || patch.whatsapp_opt_in === 1
    patch.whatsapp_opt_in = on
    patch.whatsapp_opt_in_at = on ? nowIso : null
    if (on) patch.whatsapp_opt_in_source = (body.whatsapp_opt_in_source as string) || 'staff_update'
  }
  if ('email_opt_in' in patch) {
    const on = patch.email_opt_in === true || patch.email_opt_in === 1
    patch.email_opt_in = on
    patch.email_opt_in_at = on ? nowIso : null
    if (on) patch.email_opt_in_source = (body.email_opt_in_source as string) || 'staff_update'
  }
  if ('unsubscribed_at' in patch && patch.unsubscribed_at === null) {
    // Manual re-subscribe clears the unsubscribe marker.
  }

  const { data, error } = await supabase
    .from('guests')
    .update({ ...patch, updated_at: nowIso })
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let tagNames: string[] | undefined
  if (Array.isArray(tags)) {
    tagNames = await setGuestTags(getD1(), auth.tenantId, id, tags.map((t) => String(t)))
  } else {
    tagNames = await getGuestTagNames(getD1(), auth.tenantId, id)
  }

  return NextResponse.json({ ...data, tags: tagNames })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { id } = await params
  const { error } = await supabase
    .from('guests')
    .delete()
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
