import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'
import { channelRecipient, filterSegmentGuests, loadSegmentGuests, normalizeSegmentFilter } from '@/lib/segments'
import type { CampaignChannel, SegmentFilter } from '@/types'

/**
 * GET /api/segments/preview?filter=<json>&segment_id=<id>&channel=whatsapp|email
 * Returns the matching guest count, the channel-ready count (consent + opt-in),
 * and a sample list. Only guests who opted in on the channel (and did not
 * unsubscribe) count as ready recipients.
 */
export async function GET(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const url = new URL(request.url)
  let filter: SegmentFilter = {}
  const filterParam = url.searchParams.get('filter')
  const segmentId = url.searchParams.get('segment_id')

  if (segmentId) {
    const { data: seg } = await supabase
      .from('saved_segments')
      .select('filter_json')
      .eq('id', segmentId)
      .eq('tenant_id', auth.tenantId)
      .maybeSingle()
    if (!seg) return NextResponse.json({ error: 'Segment not found' }, { status: 404 })
    filter = normalizeSegmentFilter(seg.filter_json)
  } else if (filterParam) {
    try {
      filter = normalizeSegmentFilter(JSON.parse(filterParam))
    } catch {
      return NextResponse.json({ error: 'filter must be valid JSON' }, { status: 400 })
    }
  }

  const channelParam = url.searchParams.get('channel')
  const channel: CampaignChannel | null = channelParam === 'whatsapp' || channelParam === 'email' ? channelParam : null

  const all = await loadSegmentGuests(getD1(), auth.tenantId)
  const matched = filterSegmentGuests(all, filter)
  let ready = matched
  if (channel) {
    ready = matched.filter((g) => channelRecipient(g, channel).ok)
  }

  const sample = (channel ? ready : matched).slice(0, 25).map((g) => ({
    id: g.id,
    name: g.name,
    phone: g.phone,
    email: g.email ?? null,
    guest_type: g.guest_type ?? null,
    tags: g.tags,
    whatsapp_opt_in: !!g.whatsapp_opt_in,
    email_opt_in: !!g.email_opt_in,
    unsubscribed_at: g.unsubscribed_at ?? null,
    last_check_out: g.last_check_out,
    stay_count: g.stay_count,
  }))

  return NextResponse.json({
    filter,
    channel,
    count: matched.length,
    ready_count: ready.length,
    blocked_count: channel ? matched.length - ready.length : 0,
    sample,
  })
}
