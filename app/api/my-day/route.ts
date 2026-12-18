import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { enquiriesDueForFollowUp } from '@/lib/enquiry-follow-up'
import { addDaysToDateStr, tenantDateOf } from '@/lib/date-range'
import { countNudgeDue, countReadyToAsk, getD1 } from '@/lib/review-requests-server'
import type { MyDayEnquiry, MyDayPayload, MyDayStay } from '@/lib/my-day'
import type { Enquiry, UserRole } from '@/types'

export const dynamic = 'force-dynamic'

const LIST_LIMIT = 8

function toEnquiryRow(e: Enquiry): MyDayEnquiry {
  return {
    id: e.id,
    guest_name: e.guest_name,
    phone: e.phone,
    room_or_package_interest: e.room_or_package_interest ?? null,
    status: e.status,
    source: e.source,
    source_campaign_id: e.source_campaign_id ?? null,
    follow_up_due_at: e.follow_up_due_at ?? null,
    received_at: e.received_at ?? null,
    created_at: e.created_at,
  }
}

/**
 * GET /api/my-day — the Dashboard's Today view:
 * arrivals today, in-house, departures, tomorrow's arrivals; follow-ups due,
 * new enquiries, interested enquiries, new campaign replies; review nudges.
 */
export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', auth.user.id)
    .single()
  const role = (profile?.role ?? 'front_desk') as UserRole

  const now = Date.now()
  const todayStr = tenantDateOf(now)
  const tomorrowStr = addDaysToDateStr(todayStr, 1)
  const db = getD1()

  const stayRows = await db
    .prepare(
      `SELECT s.id, s.guest_id, s.check_in_date, s.check_out_date, s.status, s.room_package, s.host_name, s.party_size,
              COALESCE(g.name, '') AS guest_name, COALESCE(g.phone, '') AS phone
       FROM stays s
       LEFT JOIN guests g ON g.id = s.guest_id AND g.tenant_id = s.tenant_id
       WHERE s.tenant_id = ? AND s.status != 'cancelled'
         AND (
           s.check_in_date IN (?, ?)
           OR (s.check_in_date <= ? AND s.check_out_date >= ? AND s.status = 'checked_in')
           OR s.check_out_date = ?
         )
       ORDER BY s.check_in_date ASC`
    )
    .bind(auth.tenantId, todayStr, tomorrowStr, todayStr, todayStr, todayStr)
    .all()

  const stays = (stayRows.results ?? []) as MyDayStay[]
  const todayStays = stays.filter((s) => s.check_in_date === todayStr)
  const tomorrowStays = stays.filter((s) => s.check_in_date === tomorrowStr)
  const inHouse = stays
    .filter((s) => s.status === 'checked_in' && s.check_in_date <= todayStr && s.check_out_date > todayStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))
  const departures = stays
    .filter((s) => s.check_out_date === todayStr && s.check_in_date < todayStr)
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name))

  const byStatus = (statuses: string[]) =>
    supabase
      .from('enquiries')
      .select('*')
      .eq('tenant_id', auth.tenantId)
      .in('status', statuses)
      .order('created_at', { ascending: false })

  const [{ data: contactedRows }, { data: freshRows }, { data: interestedRows }] = await Promise.all([
    byStatus(['contacted', 'follow_up']),
    byStatus(['new']),
    byStatus(['interested']),
  ])

  const due = enquiriesDueForFollowUp((contactedRows ?? []) as Enquiry[])
  const newEnquiries = (freshRows ?? []) as Enquiry[]
  const interested = (interestedRows ?? []) as Enquiry[]
  const campaignReplies = newEnquiries.filter((e) => !!e.source_campaign_id)

  const settings = await getTenantSettings(supabase, auth.tenantId)
  let reviewNudgesDue = 0
  let readyToAsk = 0
  if (settings.reviews_enabled) {
    try {
      ;[reviewNudgesDue, readyToAsk] = await Promise.all([
        countNudgeDue(db, auth.tenantId, settings, now),
        countReadyToAsk(db, auth.tenantId, now),
      ])
    } catch (e) {
      console.error('[api/my-day] reviews', e)
    }
  }

  const payload: MyDayPayload = {
    role,
    firstName: (profile?.full_name ?? '').trim().split(/\s+/)[0] ?? '',
    now: new Date(now).toISOString(),
    today: {
      date: todayStr,
      arrivals: todayStays.sort((a, b) => a.guest_name.localeCompare(b.guest_name)),
      inHouse,
      departures,
    },
    tomorrow: { date: tomorrowStr, arrivals: tomorrowStays.sort((a, b) => a.guest_name.localeCompare(b.guest_name)) },
    work: {
      followUpsDue: due.length,
      followUps: due.slice(0, LIST_LIMIT).map(toEnquiryRow),
      newEnquiries: newEnquiries.length,
      newEnquiryList: newEnquiries.slice(0, LIST_LIMIT).map(toEnquiryRow),
      interested: interested.length,
      interestedList: interested.slice(0, LIST_LIMIT).map(toEnquiryRow),
      campaignReplies: campaignReplies.length,
      campaignReplyList: campaignReplies.slice(0, LIST_LIMIT).map(toEnquiryRow),
      reviewsEnabled: settings.reviews_enabled,
      reviewNudgesDue,
      readyToAsk,
    },
  }
  return NextResponse.json(payload)
}
