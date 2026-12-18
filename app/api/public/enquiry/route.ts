import { NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { normalizeIndianPhone } from '@/lib/utils'
import { findExistingGuest } from '@/lib/guest-match'

/**
 * Public, unauthenticated enquiry intake for plain HTML forms on the resort
 * website. Protection: honeypot + rate limit + validation.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

const rateLimitMap = new Map<string, number[]>()
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 10

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const windowStart = now - RATE_LIMIT_WINDOW_MS
  const timestamps = (rateLimitMap.get(ip) || []).filter((t) => t > windowStart)
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) return true
  timestamps.push(now)
  rateLimitMap.set(ip, timestamps)
  return false
}

function appendNote(existing: string | null | undefined, addition: string): string {
  const stamped = `[${new Date().toISOString()}] ${addition}`
  return existing ? `${existing}\n${stamped}` : stamped
}

export async function POST(request: Request) {
  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'

  if (isRateLimited(clientIp)) {
    return json({ ok: false, error: 'Too many submissions — please try again in a minute.' }, 429)
  }

  let body: any
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: 'Invalid request body' }, 400)
  }

  // Honeypot
  if (typeof body?.website === 'string' && body.website.trim() !== '') {
    return json({ ok: true, enquiry_id: null })
  }

  const rawName = (body?.name || '').trim() || 'Website Enquiry'
  const normalizedPhone = normalizeIndianPhone((body?.phone || '').trim())
  if (!normalizedPhone || normalizedPhone.replace(/\D/g, '').length < 12) {
    return json({ ok: false, error: 'A valid phone number is required' }, 400)
  }

  const interest = (body?.room_or_package_interest || body?.interest || body?.package || '').trim() || null
  const message = (body?.message || '').trim()
  const email = (body?.email || '').trim()
  const formName = (body?.form_name || '').trim()
  const page = (body?.page || '').trim() || null
  const checkIn = (body?.check_in_date || '').trim() || null
  const checkOut = (body?.check_out_date || '').trim() || null
  const partyRaw = Number.parseInt(String(body?.party_size ?? ''), 10)
  const partySize = Number.isFinite(partyRaw) && partyRaw > 0 ? partyRaw : null
  const utm = body?.utm || {}

  const admin = createAdminClient()

  const { data: tenantRows } = await admin.from('tenants').select('id').limit(1)
  const tenantId = tenantRows?.[0]?.id
  if (!tenantId) {
    return json({ ok: false, error: 'Property not configured' }, 503)
  }

  const noteLines = [
    formName ? `Form: ${formName}` : null,
    email ? `Email: ${email}` : null,
    checkIn ? `Check-in: ${checkIn}` : null,
    checkOut ? `Check-out: ${checkOut}` : null,
    partySize ? `Party: ${partySize}` : null,
    message ? `Message: ${message}` : null,
  ].filter(Boolean)
  const noteAddition = noteLines.join(' · ')

  const rawPayload = JSON.stringify({ ...body, ip: clientIp, received_at: new Date().toISOString() })

  const { data: existingEnquiries } = await admin
    .from('enquiries')
    .select('id, status, room_or_package_interest, notes')
    .eq('tenant_id', tenantId)
    .eq('phone', normalizedPhone)
    .limit(1)

  const existingEnquiry = existingEnquiries?.[0]

  if (existingEnquiry) {
    const nowIso = new Date().toISOString()
    await admin
      .from('enquiries')
      .update({
        status: 'new',
        guest_name: rawName,
        room_or_package_interest: interest || existingEnquiry.room_or_package_interest,
        check_in_date: checkIn || undefined,
        check_out_date: checkOut || undefined,
        party_size: partySize || undefined,
        notes: noteAddition ? appendNote(existingEnquiry.notes, noteAddition) : existingEnquiry.notes,
        updated_at: nowIso,
      })
      .eq('id', existingEnquiry.id)

    await admin.from('enquiry_timeline').insert({
      enquiry_id: existingEnquiry.id,
      tenant_id: tenantId,
      event_type: 'website_form_reengagement',
      payload: rawPayload,
    })

    return json({ ok: true, enquiry_id: existingEnquiry.id, reengaged: true }, 200)
  }

  const existingGuest = await findExistingGuest(admin, tenantId, normalizedPhone, (body?.name || '').trim())

  const { data: newEnquiry, error: createError } = await admin
    .from('enquiries')
    .insert({
      tenant_id: tenantId,
      guest_name: rawName,
      phone: normalizedPhone,
      email: email || null,
      source: 'Website Form',
      status: 'new',
      room_or_package_interest: interest,
      check_in_date: checkIn,
      check_out_date: checkOut,
      party_size: partySize,
      notes: noteAddition || null,
      first_page_seen: page,
      utm_source: utm?.utm_source || null,
      utm_medium: utm?.utm_medium || null,
      utm_campaign: utm?.utm_campaign || null,
      raw_payload: rawPayload,
      converted_guest_id: existingGuest?.id || null,
    })
    .select('id')
    .single()

  if (createError || !newEnquiry) {
    return json({ ok: false, error: createError?.message || 'Failed to create enquiry' }, 500)
  }

  await admin.from('enquiry_timeline').insert({
    enquiry_id: newEnquiry.id,
    tenant_id: tenantId,
    event_type: 'website_form_enquiry_created',
    payload: rawPayload,
  })

  return json({ ok: true, enquiry_id: newEnquiry.id, reengaged: false }, 201)
}
