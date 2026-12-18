import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { normalizeIndianPhone } from '@/lib/utils'

export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data, error } = await supabase
    .from('guests')
    .select('*')
    .eq('tenant_id', auth.tenantId)
    .order('name', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json()
  const phone = body.phone ? normalizeIndianPhone(body.phone) : body.phone
  const {
    tenant_id: _t,
    id: _id,
    tags: _tags,
    ...rest
  } = body as Record<string, unknown>

  const nowIso = new Date().toISOString()
  const wa = body.whatsapp_opt_in === true || body.whatsapp_opt_in === 1
  const em = body.email_opt_in === true || body.email_opt_in === 1

  const { data, error } = await supabase
    .from('guests')
    .insert({
      ...rest,
      phone,
      tenant_id: auth.tenantId,
      whatsapp_opt_in: wa,
      whatsapp_opt_in_at: wa ? nowIso : null,
      whatsapp_opt_in_source: wa ? (body.whatsapp_opt_in_source || 'staff_entry') : null,
      email_opt_in: em,
      email_opt_in_at: em ? nowIso : null,
      email_opt_in_source: em ? (body.email_opt_in_source || 'staff_entry') : null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
