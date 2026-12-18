import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: enquiry } = await supabase
    .from('enquiries')
    .select('id, created_at, converted_guest_id')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (!enquiry) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: events } = await supabase
    .from('enquiry_timeline')
    .select('*')
    .eq('enquiry_id', id)
    .order('created_at', { ascending: true })

  const synthetic: any[] = [
    {
      id: `synthetic-created-${enquiry.id}`,
      enquiry_id: enquiry.id,
      tenant_id: auth.tenantId,
      event_type: 'created',
      payload: {},
      created_at: enquiry.created_at,
    },
  ]

  const timelineEvents: any[] = events ?? []

  if (enquiry.converted_guest_id) {
    const { data: stays } = await supabase
      .from('stays')
      .select('id, check_in_date, check_out_date, status')
      .eq('guest_id', enquiry.converted_guest_id)
      .eq('tenant_id', auth.tenantId)
      .order('created_at', { ascending: false })
      .limit(1)
    const stay = stays?.[0]
    const hasStayEvent = timelineEvents.some((e) => e.event_type === 'stay_booked')
    if (stay && !hasStayEvent) {
      synthetic.push({
        id: `synthetic-stay-${stay.id}`,
        enquiry_id: enquiry.id,
        tenant_id: auth.tenantId,
        event_type: 'stay_booked',
        payload: { check_in_date: stay.check_in_date, check_out_date: stay.check_out_date, status: stay.status },
        created_at: `${stay.check_in_date}T00:00:00.000Z`,
      })
    }
  }

  const all = [...synthetic, ...timelineEvents].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  return NextResponse.json({ events: all })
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
    .select('id')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (!enquiry) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = (await req.json()) as { event_type: string; payload?: Record<string, unknown> }

  const { data, error } = await supabase
    .from('enquiry_timeline')
    .insert({
      enquiry_id: id,
      tenant_id: auth.tenantId,
      event_type: body.event_type,
      payload: body.payload ?? {},
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ event: data })
}
