import { createClient } from '@/lib/supabase/server'
import { normalizeGuestImportRow } from '@/lib/import-normalize'
import { requireAuthTenant } from '@/lib/api-auth'
import { phoneKey } from '@/lib/guest-match'
import { addGuestTags, getD1 } from '@/lib/guest-tags'
import { normalizeIndianPhone } from '@/lib/utils'
import { NextResponse } from 'next/server'

/**
 * POST /api/guests/import — bulk import from CSV/Excel rows (already parsed in the browser).
 * - Normalises phones to E.164 (+91...)
 * - Deduplicates by phone within the tenant: an existing guest is merged (empty fields
 *   filled, tags added, opt-ins only upgraded), never duplicated.
 * - Captures whatsapp_opt_in / email_opt_in with timestamp + source.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const rawRows = body?.rows
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return NextResponse.json({ error: 'Body must include rows: [...]' }, { status: 400 })
  }

  const normalized = rawRows.map((r) => normalizeGuestImportRow(r as Record<string, unknown>))

  // Existing guests keyed by last-10-digits phone.
  const { data: existingRows, error: readErr } = await supabase
    .from('guests')
    .select('*')
    .eq('tenant_id', auth.tenantId)
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 })

  const byPhone = new Map<string, any>()
  for (const g of existingRows ?? []) {
    const key = phoneKey(g.phone)
    if (key && !byPhone.has(key)) byPhone.set(key, g)
  }

  const db = getD1()
  const nowIso = new Date().toISOString()
  const errors: { row: number; reason: string }[] = []
  let created = 0
  let updated = 0
  let skipped = 0

  for (let i = 0; i < normalized.length; i++) {
    const r = normalized[i]
    const key = phoneKey(r.phone)
    if (!r.name || !key) {
      skipped++
      errors.push({ row: i + 1, reason: !r.name ? 'Missing name' : 'Missing or invalid phone' })
      continue
    }
    const phone = normalizeIndianPhone(r.phone)
    const existing = byPhone.get(key)

    if (existing) {
      const patch: Record<string, unknown> = { updated_at: nowIso }
      if (!existing.email && r.email) patch.email = r.email
      if (!existing.guest_type && r.guest_type) patch.guest_type = r.guest_type
      if (!existing.preferred_channel && r.preferred_channel) patch.preferred_channel = r.preferred_channel
      if (!existing.birthday && r.birthday) patch.birthday = r.birthday
      if (!existing.anniversary && r.anniversary) patch.anniversary = r.anniversary
      if (!existing.name && r.name) patch.name = r.name
      if (r.notes) {
        patch.notes = existing.notes ? `${existing.notes}\n${r.notes}` : r.notes
      }
      if (r.whatsapp_opt_in === true && !existing.whatsapp_opt_in) {
        patch.whatsapp_opt_in = true
        patch.whatsapp_opt_in_at = nowIso
        patch.whatsapp_opt_in_source = 'import'
      }
      if (r.email_opt_in === true && !existing.email_opt_in) {
        patch.email_opt_in = true
        patch.email_opt_in_at = nowIso
        patch.email_opt_in_source = 'import'
      }
      if (Object.keys(patch).length > 1) {
        const { error } = await supabase
          .from('guests')
          .update(patch)
          .eq('id', existing.id)
          .eq('tenant_id', auth.tenantId)
        if (error) {
          errors.push({ row: i + 1, reason: error.message })
          continue
        }
        Object.assign(existing, patch)
      }
      if (r.tags.length > 0) await addGuestTags(db, auth.tenantId, existing.id, r.tags)
      updated++
      continue
    }

    const { data: inserted, error } = await supabase
      .from('guests')
      .insert({
        tenant_id: auth.tenantId,
        name: r.name,
        phone,
        email: r.email ?? null,
        source: r.source,
        notes: r.notes ?? null,
        guest_type: r.guest_type ?? null,
        preferred_channel: r.preferred_channel ?? 'whatsapp',
        birthday: r.birthday ?? null,
        anniversary: r.anniversary ?? null,
        whatsapp_opt_in: r.whatsapp_opt_in === true,
        whatsapp_opt_in_at: r.whatsapp_opt_in === true ? nowIso : null,
        whatsapp_opt_in_source: r.whatsapp_opt_in === true ? 'import' : null,
        email_opt_in: r.email_opt_in === true,
        email_opt_in_at: r.email_opt_in === true ? nowIso : null,
        email_opt_in_source: r.email_opt_in === true ? 'import' : null,
      })
      .select('*')
      .single()

    if (error || !inserted) {
      errors.push({ row: i + 1, reason: error?.message || 'Insert failed' })
      continue
    }
    if (r.tags.length > 0) await addGuestTags(db, auth.tenantId, inserted.id, r.tags)
    byPhone.set(key, inserted)
    created++
  }

  return NextResponse.json({ inserted: created, updated, skipped, errors: errors.slice(0, 50), total: normalized.length })
}
