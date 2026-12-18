'use client'

import { createClient } from '@/lib/supabase/client'
import { followUpDueAfterCallMade, followUpDueAfterLogTouch } from '@/lib/follow-up-schedule'
import { formatTenantDateTime } from '@/lib/date-range'
import { findExistingGuest, normalizePhoneForStorage } from '@/lib/guest-match'
import { OUTCOME_LABELS, type TouchOutcome } from '@/lib/enquiry-next-step'
import type { Enquiry, EnquiryStatus } from '@/types'

/**
 * Enquiry updates shared by the Enquiries list row menu, the touch-outcome
 * prompt and the status picker. Each writes the enquiry, then a timeline event.
 */

export type ActionResult = { ok: true } | { ok: false; error: string }

export type TouchChannel = 'whatsapp' | 'call' | 'manual'

export const CHANNEL_LABELS: Record<TouchChannel, string> = {
  whatsapp: 'WhatsApp',
  call: 'Call',
  manual: 'Manual',
}

async function addTimelineEvent(enquiryId: string, eventType: string, payload?: Record<string, unknown>) {
  await fetch(`/api/enquiries/${enquiryId}/timeline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_type: eventType, payload }),
  })
}

async function patchEnquiry(enquiryId: string, patch: Record<string, unknown>): Promise<ActionResult> {
  const { error } = await createClient()
    .from('enquiries')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', enquiryId)
  return error ? { ok: false, error: error.message || 'Could not update the enquiry' } : { ok: true }
}

/**
 * Record a contact attempt. A new enquiry moves to "Contacted" with a
 * follow-up tomorrow; an enquiry already being chased gets 3 more days.
 */
export async function logLeadTouch(
  enquiry: Enquiry,
  channel: TouchChannel
): Promise<{ ok: true; touchCount: number } | { ok: false; error: string }> {
  const touchCount = (enquiry.touch_count ?? 0) + 1
  const patch: Record<string, unknown> = {
    last_contacted_at: new Date().toISOString(),
    touch_count: touchCount,
  }
  if (enquiry.status === 'new') {
    patch.status = 'contacted'
    patch.follow_up_due_at = followUpDueAfterCallMade()
  } else if (enquiry.status === 'contacted' || enquiry.status === 'follow_up') {
    patch.follow_up_due_at = followUpDueAfterLogTouch()
  }

  const result = await patchEnquiry(enquiry.id, patch)
  if (!result.ok) return result
  await addTimelineEvent(enquiry.id, 'touch_logged', { channel: CHANNEL_LABELS[channel] })
  return { ok: true, touchCount }
}

/**
 * "How did it go?" — Not interested closes the enquiry; Booked a stay marks it
 * interested; the chosen follow-up date replaces the default.
 */
export async function saveTouchOutcome(
  enquiry: Enquiry,
  outcome: TouchOutcome,
  followUpIso: string | null
): Promise<ActionResult> {
  const patch: Record<string, unknown> = { follow_up_due_at: followUpIso }
  if (outcome === 'not_interested') {
    patch.status = 'lost'
    patch.follow_up_due_at = null
  } else if (outcome === 'interested' || outcome === 'booked') {
    patch.status = 'interested'
  } else if (enquiry.status === 'new') {
    patch.status = 'contacted'
  }

  const result = await patchEnquiry(enquiry.id, patch)
  if (!result.ok) return result
  await addTimelineEvent(enquiry.id, 'touch_outcome', {
    outcome: OUTCOME_LABELS[outcome],
    ...(patch.follow_up_due_at ? { next_follow_up: formatTenantDateTime(patch.follow_up_due_at as string) } : {}),
  })
  return { ok: true }
}

/**
 * Plain status change. Converted and Lost need their own forms, so callers
 * route those to the modals.
 */
export async function updateLeadStatus(enquiry: Enquiry, newStatus: EnquiryStatus): Promise<ActionResult> {
  const patch: Record<string, unknown> = { status: newStatus }
  if (newStatus !== 'contacted' && newStatus !== 'follow_up') patch.follow_up_due_at = null
  if (newStatus === 'contacted' && enquiry.status !== 'contacted') {
    patch.last_contacted_at = new Date().toISOString()
    patch.touch_count = (enquiry.touch_count ?? 0) + 1
    patch.follow_up_due_at = followUpDueAfterCallMade()
  }

  const result = await patchEnquiry(enquiry.id, patch)
  if (!result.ok) return result
  await addTimelineEvent(enquiry.id, 'status_changed', { old_status: enquiry.status, new_status: newStatus })
  return { ok: true }
}

export async function markLeadLost(enquiry: Enquiry, reason: string): Promise<ActionResult> {
  const result = await patchEnquiry(enquiry.id, { status: 'lost', lost_reason: reason, follow_up_due_at: null })
  if (!result.ok) return result
  await addTimelineEvent(enquiry.id, 'marked_lost', { reason })
  return { ok: true }
}

export type EnquiryDetailsPatch = Pick<Enquiry, 'guest_name' | 'phone' | 'source' | 'room_or_package_interest'>

const DETAIL_LABELS: Record<keyof EnquiryDetailsPatch, string> = {
  guest_name: 'Name',
  phone: 'Phone',
  source: 'Source',
  room_or_package_interest: 'Interest',
}

/** Correct an enquiry's details, with a reason line on the timeline. */
export async function editLeadDetails(enquiry: Enquiry, patch: EnquiryDetailsPatch, reason: string): Promise<ActionResult> {
  const changed = (Object.keys(DETAIL_LABELS) as (keyof EnquiryDetailsPatch)[]).filter(
    (key) => (patch[key] ?? '') !== (enquiry[key] ?? '')
  )
  if (changed.length === 0) return { ok: false, error: 'Nothing was changed' }

  const result = await patchEnquiry(enquiry.id, Object.fromEntries(changed.map((key) => [key, patch[key]])))
  if (!result.ok) return result
  await addTimelineEvent(enquiry.id, 'enquiry_edited', {
    reason,
    changes: changed
      .map((key) => `${DETAIL_LABELS[key]}: ${enquiry[key] || '(none)'} → ${patch[key] || '(none)'}`)
      .join('; '),
  })
  return { ok: true }
}

/** Delete an enquiry; the server keeps the reason and a copy in enquiry_deletions. */
export async function deleteLead(enquiry: Enquiry, reason: string): Promise<ActionResult> {
  const res = await fetch(`/api/enquiries/${enquiry.id}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  })
  if (res.ok) return { ok: true }
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return { ok: false, error: body?.error || 'Could not delete the enquiry' }
}

/**
 * Convert an enquiry into a guest + stay: find or create the guest (by phone),
 * insert a confirmed stay for the date range, set the enquiry to "converted",
 * then send the WhatsApp confirmation (best-effort).
 */
export async function bookStayForEnquiry(
  enquiry: Pick<Enquiry, 'id' | 'guest_name' | 'phone' | 'source' | 'notes' | 'room_or_package_interest'> & {
    converted_guest_id?: string | null
  },
  tenantId: string | null | undefined,
  stay: { checkInDate: string; checkOutDate: string; roomPackage?: string | null; notes?: string; partySize?: number | null },
  opts: {
    guest?: { id: string } | 'new'
    guestName?: string
    /** Where the enquiry ends up. */
    enquiryStatus?: 'converted' | 'interested'
  } = {}
): Promise<{ ok: true; stayId: string; guestId: string } | { ok: false; error: string }> {
  const supabase = createClient()
  const guestName = opts.guestName?.trim() || enquiry.guest_name

  const guestInTenant = async (id: string) => {
    const { data } = await supabase
      .from('guests')
      .select('id')
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .maybeSingle()
    return (data as { id: string } | null) ?? null
  }

  let existing: { id: string } | null = null
  if (opts.guest === 'new') {
    existing = null
  } else if (opts.guest) {
    existing = await guestInTenant(opts.guest.id)
    if (!existing) return { ok: false, error: 'That guest record no longer exists' }
  } else {
    if (enquiry.converted_guest_id) existing = await guestInTenant(enquiry.converted_guest_id)
    existing ??= await findExistingGuest(supabase, tenantId, enquiry.phone, guestName)
  }

  let guestId: string
  if (existing) {
    guestId = existing.id
  } else {
    const { data: created, error: createErr } = await supabase
      .from('guests')
      .insert({
        name: guestName,
        phone: normalizePhoneForStorage(enquiry.phone),
        source: enquiry.source,
        notes: enquiry.notes ?? '',
        tenant_id: tenantId,
      })
      .select('id')
      .single()
    if (createErr || !created) return { ok: false, error: 'Failed to create guest record' }
    guestId = created.id
  }

  const { data: stayRow, error: stayErr } = await supabase
    .from('stays')
    .insert({
      guest_id: guestId,
      check_in_date: stay.checkInDate,
      check_out_date: stay.checkOutDate,
      notes: stay.notes ?? '',
      ...(stay.roomPackage || enquiry.room_or_package_interest
        ? { room_package: stay.roomPackage || enquiry.room_or_package_interest }
        : {}),
      ...(stay.partySize ? { party_size: stay.partySize } : {}),
      tenant_id: tenantId,
      status: 'confirmed',
    })
    .select('id')
    .single()
  if (stayErr || !stayRow) return { ok: false, error: 'Failed to book the stay' }

  await supabase
    .from('enquiries')
    .update({
      status: opts.enquiryStatus ?? 'converted',
      converted_guest_id: guestId,
      ...(guestName !== enquiry.guest_name ? { guest_name: guestName } : {}),
    })
    .eq('id', enquiry.id)

  try {
    const res = await fetch(`/api/stays/${stayRow.id}/send-confirmation`, { method: 'POST' })
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string }
      console.warn('Booking WhatsApp confirmation:', j.error ?? res.status)
    }
  } catch (e) {
    console.warn('Booking WhatsApp confirmation failed', e)
  }

  return { ok: true, stayId: stayRow.id, guestId }
}
