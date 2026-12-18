import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/utils/supabase/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { NextResponse } from 'next/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { normalizeIndianPhone } from '@/lib/utils'
import { findExistingGuest } from '@/lib/guest-match'
import { followUpDueAfterCallMade } from '@/lib/follow-up-schedule'

// In-memory rate limiting for public webhook requests (IP -> timestamps)
const rateLimitMap = new Map<string, number[]>()
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 30

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const windowStart = now - RATE_LIMIT_WINDOW_MS
  const timestamps = (rateLimitMap.get(ip) || []).filter((t) => t > windowStart)
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) return true
  timestamps.push(now)
  rateLimitMap.set(ip, timestamps)
  return false
}

async function insertEnquiryIfAbsent(
  tenantId: string,
  phone: string,
  fields: Record<string, unknown>
): Promise<{ id: string | null; inserted: boolean }> {
  const db = getCloudflareContext().env.DB
  const row: Record<string, unknown> = {
    id: crypto.randomUUID(),
    tenant_id: tenantId,
    phone,
    ...fields,
  }

  const keys = Object.keys(row)
  const params = keys.map((k) => {
    const value = row[k]
    return value && typeof value === 'object' ? JSON.stringify(value) : value
  })

  const sql =
    `INSERT INTO \`enquiries\` (${keys.map((k) => `\`${k}\``).join(',')}) ` +
    `SELECT ${keys.map(() => '?').join(',')} ` +
    'WHERE NOT EXISTS (SELECT 1 FROM `enquiries` WHERE `tenant_id` = ? AND `phone` = ?)'

  const result = await db.prepare(sql).bind(...params, tenantId, phone).run()

  if ((result.meta?.changes ?? 0) > 0) {
    return { id: row.id as string, inserted: true }
  }

  const { results } = await db
    .prepare('SELECT `id` FROM `enquiries` WHERE `tenant_id` = ? AND `phone` = ? LIMIT 1')
    .bind(tenantId, phone)
    .all()

  return { id: (results?.[0]?.id as string) ?? null, inserted: false }
}

/** GET /api/enquiries — all enquiries for the signed-in tenant. */
export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data, error } = await supabase
    .from('enquiries')
    .select('*')
    .eq('tenant_id', auth.tenantId)
    .order('updated_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const webhookSecretHeader = request.headers.get('x-webhook-secret')

  // ── 1. PUBLIC WEBSITE WEBHOOK FLOW (x-webhook-secret present) ───────────────
  if (webhookSecretHeader !== null) {
    const expectedSecret = process.env.WEBHOOK_SHARED_SECRET
    if (!expectedSecret || webhookSecretHeader !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createAdminClient()

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('cf-connecting-ip') ||
      'unknown'

    if (isRateLimited(clientIp)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
    }

    let body: any
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
    }

    const {
      source = 'website_floating_widget',
      type = 'whatsapp_enquiry',
      name,
      phone,
      email,
      interest,
      room_or_package_interest,
      check_in_date,
      check_out_date,
      party_size,
      message,
      page,
      referrer,
      device,
      utm = {},
      ip = clientIp,
      ts,
      tenant_id,
    } = body ?? {}

    const interestValue = interest || room_or_package_interest || null

    // Resolve the tenant: explicit body.tenant_id (validated) or the first tenant.
    let tenantId: string | undefined
    if (typeof tenant_id === 'string' && tenant_id) {
      const { data: t } = await supabase.from('tenants').select('id').eq('id', tenant_id).limit(1)
      tenantId = t?.[0]?.id
    }
    if (!tenantId) {
      const { data: tenantData } = await supabase.from('tenants').select('id').limit(1)
      tenantId = tenantData?.[0]?.id
    }
    if (!tenantId) return NextResponse.json({ error: 'Tenant not configured' }, { status: 503 })

    const rawPayloadStr = typeof body === 'string' ? body : JSON.stringify(body)

    // Anonymous website events (call_click, widget_open)
    if (type === 'call_click' || type === 'widget_open') {
      await supabase.from('website_events').insert({
        tenant_id: tenantId,
        event_type: type,
        source,
        page: page || null,
        referrer: referrer || null,
        device: device || null,
        ip: ip || clientIp,
        utm_source: utm?.utm_source || null,
        utm_medium: utm?.utm_medium || null,
        utm_campaign: utm?.utm_campaign || null,
        raw_payload: rawPayloadStr,
      })
      return NextResponse.json({ ok: true }, { status: 200 })
    }

    const ENQUIRY_TYPE_SOURCE: Record<string, string> = {
      whatsapp_enquiry: 'Website WhatsApp',
      enquiry_lead: 'Website Form',
      contact_lead: 'Website Form',
      appointment_lead: 'Website Form',
    }

    if (ENQUIRY_TYPE_SOURCE[type]) {
      const enquirySource = ENQUIRY_TYPE_SOURCE[type]
      const rawName = (name || '').trim() || 'Website Enquiry'
      const rawPhone = (phone || '').trim()
      const normalizedPhone = normalizeIndianPhone(rawPhone)
      const notesParts = []
      if (email) notesParts.push(`Email: ${email}`)
      if (message) notesParts.push(`Message: ${message}`)
      if (check_in_date) notesParts.push(`Check-in: ${check_in_date}`)
      if (check_out_date) notesParts.push(`Check-out: ${check_out_date}`)
      if (party_size) notesParts.push(`Party: ${party_size}`)
      const notes = notesParts.length ? notesParts.join('\n') : undefined

      if (!normalizedPhone) {
        return NextResponse.json({ error: 'Phone number is required' }, { status: 400 })
      }

      const { data: existingEnquiries } = await supabase
        .from('enquiries')
        .select('id, status, room_or_package_interest')
        .eq('tenant_id', tenantId)
        .eq('phone', normalizedPhone)
        .limit(1)

      const existingEnquiry = existingEnquiries?.[0]

      if (existingEnquiry) {
        const nowIso = new Date().toISOString()
        await supabase
          .from('enquiries')
          .update({
            status: 'new',
            room_or_package_interest: interestValue || existingEnquiry.room_or_package_interest,
            updated_at: nowIso,
            ...(notes ? { notes } : {}),
          })
          .eq('id', existingEnquiry.id)

        await supabase.from('enquiry_timeline').insert({
          enquiry_id: existingEnquiry.id,
          tenant_id: tenantId,
          event_type: 'website_reengagement',
          payload: { source, type, interest: interestValue, page, referrer, device, utm, ts: ts || nowIso },
        })

        return NextResponse.json({ ok: true, enquiry_id: existingEnquiry.id, reengaged: true }, { status: 200 })
      }

      const existingGuest = await findExistingGuest(supabase, tenantId, normalizedPhone, (name || '').trim())

      const created = await insertEnquiryIfAbsent(tenantId, normalizedPhone, {
        guest_name: rawName,
        email: email || null,
        source: enquirySource,
        status: 'new',
        notes: notes || null,
        room_or_package_interest: interestValue,
        check_in_date: check_in_date || null,
        check_out_date: check_out_date || null,
        party_size: party_size || null,
        first_page_seen: page || null,
        utm_source: utm?.utm_source || null,
        utm_medium: utm?.utm_medium || null,
        utm_campaign: utm?.utm_campaign || null,
        raw_payload: rawPayloadStr,
        converted_guest_id: existingGuest?.id || null,
      })

      if (!created.id) {
        return NextResponse.json({ error: 'Failed to create enquiry' }, { status: 500 })
      }
      if (!created.inserted) {
        return NextResponse.json({ ok: true, enquiry_id: created.id, reengaged: true }, { status: 200 })
      }

      await supabase.from('enquiry_timeline').insert({
        enquiry_id: created.id,
        tenant_id: tenantId,
        event_type: 'enquiry_created_via_webhook',
        payload: { source, type, interest: interestValue, page, referrer, device, utm, ts: ts || new Date().toISOString() },
      })

      return NextResponse.json({ ok: true, enquiry_id: created.id }, { status: 201 })
    }

    await supabase.from('website_events').insert({
      tenant_id: tenantId,
      event_type: type,
      source,
      page: page || null,
      referrer: referrer || null,
      device: device || null,
      ip: ip || clientIp,
      raw_payload: rawPayloadStr,
    })

    return NextResponse.json({ ok: true }, { status: 200 })
  }

  // ── 2. INTERNAL AUTHENTICATED STAFF USER FLOW ────────────────────────────────
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json()
  const normalizedPhone = normalizeIndianPhone(body.phone || '')
  const {
    tenant_id: _t,
    id: _id,
    converted_guest_id: _g,
    touch_count: _tc,
    ...rest
  } = body as Record<string, unknown>

  const receivedAt = typeof rest.received_at === 'string' && rest.received_at ? rest.received_at : new Date().toISOString()

  const { data, error } = await supabase
    .from('enquiries')
    .insert({
      ...rest,
      phone: normalizedPhone || body.phone,
      tenant_id: auth.tenantId,
      status: body.status || 'new',
      received_at: receivedAt,
      ...(body.status === 'contacted' && body.follow_up_due_at === undefined ? { follow_up_due_at: followUpDueAfterCallMade() } : {}),
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('enquiry_timeline').insert({
    enquiry_id: data.id,
    tenant_id: auth.tenantId,
    event_type: 'created',
    payload: { source: data.source },
  })

  return NextResponse.json(data, { status: 201 })
}
