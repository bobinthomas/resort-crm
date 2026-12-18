import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'

/** GET/POST /api/enquiries/[id]/record — optional stay record captured on conversion. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data } = await supabase
    .from('stay_records')
    .select('*')
    .eq('enquiry_id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()

  return NextResponse.json({ record: data ?? null })
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: enquiry } = await supabase
    .from('enquiries')
    .select('id, converted_guest_id')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (!enquiry) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = (await req.json()) as {
    stay_id?: string
    room_package?: string
    notes?: string
    feedback?: string
    follow_up_plan?: string
    follow_up_date?: string
  }

  const { data, error } = await supabase
    .from('stay_records')
    .upsert({
      enquiry_id: id,
      tenant_id: auth.tenantId,
      stay_id: body.stay_id ?? null,
      guest_id: enquiry.converted_guest_id ?? null,
      room_package: body.room_package ?? '',
      notes: body.notes ?? '',
      feedback: body.feedback ?? '',
      follow_up_plan: body.follow_up_plan ?? '',
      follow_up_date: body.follow_up_date || null,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('enquiry_timeline').insert({
    enquiry_id: id,
    tenant_id: auth.tenantId,
    event_type: 'stay_recorded',
    payload: { room_package: body.room_package ?? '' },
  })

  return NextResponse.json({ record: data })
}
