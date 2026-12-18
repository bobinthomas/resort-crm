type SupabaseClient = any
import { normalizePhoneForStorage } from '@/lib/guest-match'
import type { EnquirySource } from '@/types'

export async function upsertEnquiryFromWhatsAppMessage(
  admin: SupabaseClient,
  tenantId: string,
  input: { from: string; text?: string; profileName?: string },
  defaultSource: EnquirySource = 'WhatsApp'
) {
  const phone = normalizePhoneForStorage(input.from) || input.from
  const guest_name = input.profileName?.trim() || (phone ? `WhatsApp ${phone}` : 'WhatsApp contact')

  const snippet = input.text?.trim() || '(no text)'
  const noteLine = `[${new Date().toISOString()}] ${snippet}`

  const { data: existing } = await admin
    .from('enquiries')
    .select('id, notes')
    .eq('tenant_id', tenantId)
    .eq('phone', phone)
    .in('status', ['new', 'contacted', 'interested', 'follow_up'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existing?.id) {
    const prev = existing.notes?.trim() ?? ''
    const nextNotes = prev ? `${prev}\n${noteLine}` : noteLine
    const { error } = await admin
      .from('enquiries')
      .update({ notes: nextNotes, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) throw error
    await admin.from('enquiry_timeline').insert({
      enquiry_id: existing.id,
      tenant_id: tenantId,
      event_type: 'note_added',
      payload: { channel: 'WhatsApp', text: snippet },
    })
    return { action: 'updated' as const, enquiryId: existing.id }
  }

  const { data: inserted, error } = await admin
    .from('enquiries')
    .insert({
      tenant_id: tenantId,
      guest_name,
      phone,
      source: defaultSource,
      status: 'new',
      notes: noteLine,
    })
    .select('id')
    .single()

  if (error) throw error
  return { action: 'created' as const, enquiryId: inserted.id }
}
