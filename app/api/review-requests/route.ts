import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { findExistingGuest } from '@/lib/guest-match'
import { getWhatsAppUrl, validateEnquiryPhone } from '@/lib/utils'
import {
  MESSAGE_MAX_LENGTH,
  buildReviewMessage,
  draftReviewMessage,
  isOpenState,
  newReviewCode,
  reviewLink,
} from '@/lib/review-requests'
import { countNudgeDue, getD1, toReviewClientSettings, withState } from '@/lib/review-requests-server'
import type { ReviewRequest } from '@/types'

export const dynamic = 'force-dynamic'

function appBaseUrl(request: Request): string {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, '')
}

/**
 * GET /api/review-requests
 *   ?count=1          → { enabled, nudgeDue } for the sidebar badge
 *   ?guestIds=a,b,…   → { settings, requests } for the profile button and ask window
 */
export async function GET(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const settings = await getTenantSettings(supabase, auth.tenantId)
  const url = new URL(request.url)

  if (url.searchParams.get('count')) {
    if (!settings.reviews_enabled) return NextResponse.json({ enabled: false, nudgeDue: 0 })
    const nudgeDue = await countNudgeDue(getD1(), auth.tenantId, settings)
    return NextResponse.json({ enabled: true, nudgeDue })
  }

  const ids = (url.searchParams.get('guestIds') || url.searchParams.get('patientIds') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200)

  let requests: ReturnType<typeof withState>[] = []
  if (ids.length > 0) {
    const { data, error } = await supabase
      .from('review_requests')
      .select('*')
      .eq('tenant_id', auth.tenantId)
      .in('guest_id', ids)
      .order('asked_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const now = Date.now()
    requests = ((data ?? []) as ReviewRequest[]).map((r) => withState(r, settings, now))
  }

  return NextResponse.json({ settings: toReviewClientSettings(settings), requests })
}

/** POST /api/review-requests — log a new ask and return the wa.me link to open. */
export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const settings = await getTenantSettings(supabase, auth.tenantId)
  if (!settings.reviews_enabled) {
    return NextResponse.json({ error: 'Review requests are turned off in Settings → Reviews' }, { status: 400 })
  }
  if (!settings.google_review_url) {
    return NextResponse.json({ error: 'Add your Google review link in Settings → Reviews first' }, { status: 400 })
  }

  const rawMessage = typeof body.message === 'string' ? body.message.trim() : ''
  if (rawMessage.length > MESSAGE_MAX_LENGTH) {
    return NextResponse.json({ error: `Message is longer than ${MESSAGE_MAX_LENGTH} characters` }, { status: 400 })
  }

  // ── Which guest ──────────────────────────────────────────────
  let guest: { id: string; name: string; phone: string } | null = null
  let newGuest: { name: string; phone: string } | null = null

  if (typeof body.guestId === 'string' && body.guestId) {
    const { data } = await supabase
      .from('guests')
      .select('id, name, phone')
      .eq('id', body.guestId)
      .eq('tenant_id', auth.tenantId)
      .maybeSingle()
    if (!data) return NextResponse.json({ error: 'Guest not found' }, { status: 404 })
    guest = data
  } else if (body.newGuest && typeof body.newGuest === 'object') {
    const name = String(body.newGuest.name ?? '').trim()
    if (!name) return NextResponse.json({ error: 'Enter the guest’s full name' }, { status: 400 })
    const checked = validateEnquiryPhone(String(body.newGuest.phone ?? ''), false)
    if ('error' in checked) return NextResponse.json({ error: checked.error }, { status: 400 })
    const existing = await findExistingGuest(supabase, auth.tenantId, checked.phone, name)
    if (existing) {
      guest = { id: existing.id, name: existing.name ?? name, phone: existing.phone ?? checked.phone }
    } else {
      newGuest = { name, phone: checked.phone }
    }
  } else {
    return NextResponse.json({ error: 'Choose a guest or add a new one' }, { status: 400 })
  }

  // ── One open request per guest ───────────────────────────────
  if (guest) {
    const { data: rows, error } = await supabase
      .from('review_requests')
      .select('*')
      .eq('tenant_id', auth.tenantId)
      .eq('guest_id', guest.id)
      .order('asked_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const now = Date.now()
    const live = ((rows ?? []) as ReviewRequest[]).map((r) => withState(r, settings, now)).filter((r) => r.state !== 'cancelled')
    const blocking = live.find((r) => isOpenState(r.state) || r.state === 'reviewed')
    if (blocking) {
      return NextResponse.json(
        { error: blocking.state === 'reviewed' ? 'This guest has already reviewed' : 'This guest already has an open request', existing: blocking },
        { status: 409 }
      )
    }
    if (live.length > 0 && body.confirmAskAgain !== true) {
      return NextResponse.json(
        { error: 'This guest was asked before and did not review. Tick Ask again to send.', existing: live[0], needsConfirm: true },
        { status: 409 }
      )
    }
  }

  const phoneCheck = validateEnquiryPhone(String(guest?.phone ?? newGuest?.phone ?? ''), false)
  if ('error' in phoneCheck) {
    return NextResponse.json({ error: `The guest’s phone is not a valid mobile number: ${phoneCheck.error}` }, { status: 400 })
  }

  // Optional link to the checked-out stay the ask came from.
  let stayId: string | null = null
  if (guest && typeof body.stayId === 'string' && body.stayId) {
    const { data: stayRow } = await supabase
      .from('stays')
      .select('id, guest_id')
      .eq('id', body.stayId)
      .eq('tenant_id', auth.tenantId)
      .maybeSingle()
    if (stayRow && stayRow.guest_id === guest.id) stayId = stayRow.id
  }

  // ── Create the guest only now, when the request is sent ──────
  if (!guest && newGuest) {
    const nowIso = new Date().toISOString()
    const { data: created, error } = await supabase
      .from('guests')
      .insert({
        tenant_id: auth.tenantId,
        name: newGuest.name,
        phone: newGuest.phone,
        source: 'Walk-in',
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('id, name, phone')
      .single()
    if (error || !created) {
      return NextResponse.json({ error: error?.message || 'Could not add the guest' }, { status: 500 })
    }
    guest = created
  }
  if (!guest) return NextResponse.json({ error: 'Choose a guest' }, { status: 400 })

  const template = rawMessage || draftReviewMessage(settings.review_request_template, guest.name, settings.name)
  const base = appBaseUrl(request)

  // ── Insert, retrying the rare code clash ───────────────────────
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newReviewCode()
    const message = buildReviewMessage(template, {
      name: guest.name?.split(/\s+/)[0] || 'there',
      tenant_name: settings.name,
      review_link: reviewLink(code, base),
    })
    const nowIso = new Date().toISOString()
    const { data: created, error } = await supabase
      .from('review_requests')
      .insert({
        tenant_id: auth.tenantId,
        guest_id: guest.id,
        stay_id: stayId,
        code,
        phone: phoneCheck.phone,
        message,
        asked_at: nowIso,
        asked_by: auth.user.id,
        open_count: 0,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single()
    if (!error && created) {
      return NextResponse.json(
        {
          request: withState(created as ReviewRequest, settings),
          guest,
          whatsappUrl: getWhatsAppUrl(phoneCheck.phone, message),
        },
        { status: 201 }
      )
    }
    if (!/UNIQUE/i.test(error?.message ?? '')) {
      return NextResponse.json({ error: error?.message || 'Could not log the request' }, { status: 500 })
    }
  }
  return NextResponse.json({ error: 'Could not create a unique link, try again' }, { status: 500 })
}
