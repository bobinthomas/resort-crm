import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'

type GuestTimelineItem = {
  id: string
  kind: 'enquiry' | 'stay' | 'note' | 'campaign' | 'review'
  at: string
  title: string
  detail?: string
  meta?: Record<string, unknown>
}

/** GET /api/guests/[id]/timeline — unified guest profile timeline. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: guest } = await supabase
    .from('guests')
    .select('id, name, phone')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!guest) return NextResponse.json({ error: 'Guest not found' }, { status: 404 })

  const [enquiriesRes, staysRes, notesRes, recipientsRes, reviewsRes, campaignsRes] = await Promise.all([
    supabase
      .from('enquiries')
      .select('*')
      .eq('tenant_id', auth.tenantId)
      .or(`converted_guest_id.eq.${id},phone.eq.${guest.phone}`)
      .order('received_at', { ascending: false }),
    supabase.from('stays').select('*').eq('tenant_id', auth.tenantId).eq('guest_id', id).order('check_in_date', { ascending: false }),
    supabase.from('guest_contact_logs').select('*').eq('tenant_id', auth.tenantId).eq('guest_id', id).order('created_at', { ascending: false }),
    supabase.from('campaign_recipients').select('*').eq('tenant_id', auth.tenantId).eq('guest_id', id).order('queued_at', { ascending: false }),
    supabase.from('review_requests').select('*').eq('tenant_id', auth.tenantId).eq('guest_id', id).order('asked_at', { ascending: false }),
    supabase.from('campaigns').select('id, name, channel').eq('tenant_id', auth.tenantId),
  ])

  const campaignNames = new Map<string, { name: string; channel: string }>(
    (campaignsRes.data ?? []).map((c: any) => [c.id, { name: c.name, channel: c.channel }])
  )

  const items: GuestTimelineItem[] = []

  for (const e of enquiriesRes.data ?? []) {
    items.push({
      id: `enquiry-${e.id}`,
      kind: 'enquiry',
      at: e.received_at || e.created_at,
      title: `Enquiry · ${e.status}`,
      detail: [e.room_or_package_interest, e.source, e.check_in_date ? `${e.check_in_date}${e.check_out_date ? ` → ${e.check_out_date}` : ''}` : null]
        .filter(Boolean)
        .join(' · '),
    })
  }
  for (const s of staysRes.data ?? []) {
    items.push({
      id: `stay-${s.id}`,
      kind: 'stay',
      at: `${s.check_in_date}T12:00:00.000Z`,
      title: `Stay · ${s.status.replace('_', ' ')}`,
      detail: `${s.check_in_date} → ${s.check_out_date}${s.room_package ? ` · ${s.room_package}` : ''}${s.party_size ? ` · ${s.party_size} guests` : ''}`,
    })
  }
  for (const n of notesRes.data ?? []) {
    items.push({ id: `note-${n.id}`, kind: 'note', at: n.created_at, title: 'Note', detail: n.body })
  }
  for (const r of recipientsRes.data ?? []) {
    const c = campaignNames.get(r.campaign_id)
    items.push({
      id: `campaign-${r.id}`,
      kind: 'campaign',
      at: r.replied_at || r.sent_at || r.queued_at || r.created_at,
      title: `${c?.name || 'Campaign'} · ${r.status}${r.replied_at ? ' · replied' : ''}`,
      detail: `${c?.channel || ''} to ${r.channel_address}`,
    })
  }
  for (const rv of reviewsRes.data ?? []) {
    items.push({ id: `review-${rv.id}`, kind: 'review', at: rv.asked_at, title: 'Review request', detail: rv.reviewed_at ? 'Reviewed' : rv.nudged_at ? 'Nudged' : 'Asked' })
  }

  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  return NextResponse.json({ items })
}
