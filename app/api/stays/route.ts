import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { tenantDateOf } from '@/lib/date-range'

export async function GET(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { searchParams } = new URL(request.url)
  const upcoming = searchParams.get('upcoming') === 'true'
  const guestId = searchParams.get('guest_id')

  let query = supabase
    .from('stays')
    .select('*, guest:guests(name, phone)')
    .eq('tenant_id', auth.tenantId)
    .order('check_in_date', { ascending: true })

  if (upcoming) {
    query = query.gte('check_in_date', tenantDateOf())
  }
  if (guestId) {
    query = query.eq('guest_id', guestId)
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json()
  const { tenant_id: _t, id: _id, ...rest } = body as Record<string, unknown>

  if (!rest.guest_id) return NextResponse.json({ error: 'Choose a guest' }, { status: 400 })
  if (!rest.check_in_date || !rest.check_out_date) {
    return NextResponse.json({ error: 'Check-in and check-out dates are required' }, { status: 400 })
  }
  if (String(rest.check_out_date) < String(rest.check_in_date)) {
    return NextResponse.json({ error: 'Check-out must be on or after check-in' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('stays')
    .insert({ ...rest, tenant_id: auth.tenantId, status: 'confirmed' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
