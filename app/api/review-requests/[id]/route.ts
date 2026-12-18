import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { getTenantSettings } from '@/lib/settings'
import { getWhatsAppUrl, validateEnquiryPhone } from '@/lib/utils'
import {
  MESSAGE_MAX_LENGTH,
  buildReviewMessage,
  canCancelAsk,
  canUndoNudge,
  draftReviewMessage,
  reviewLink,
} from '@/lib/review-requests'
import { withState } from '@/lib/review-requests-server'
import type { ReviewRequest } from '@/types'

export const dynamic = 'force-dynamic'

type Action = 'nudge' | 'undo_nudge' | 'mark_reviewed' | 'unmark_reviewed' | 'skip' | 'cancel'
const ACTIONS: Action[] = ['nudge', 'undo_nudge', 'mark_reviewed', 'unmark_reviewed', 'skip', 'cancel']

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 })
}

/** PATCH /api/review-requests/[id] — every change to a request, by `action`. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const action = body?.action as Action
  if (!ACTIONS.includes(action)) {
    return NextResponse.json({ error: `action must be one of ${ACTIONS.join(', ')}` }, { status: 400 })
  }

  const { data: row } = await supabase
    .from('review_requests')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (!row) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

  const settings = await getTenantSettings(supabase, auth.tenantId)
  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  const current = withState(row as ReviewRequest, settings, now)
  const userId = auth.user.id

  let update: Record<string, unknown>
  let whatsappUrl: string | undefined

  switch (action) {
    case 'nudge': {
      if (current.state !== 'nudge_due') return conflict('This request is not due a nudge')
      const raw = typeof body.message === 'string' ? body.message.trim() : ''
      if (raw.length > MESSAGE_MAX_LENGTH) {
        return NextResponse.json({ error: `Message is longer than ${MESSAGE_MAX_LENGTH} characters` }, { status: 400 })
      }
      const { data: guest } = await supabase
        .from('guests')
        .select('id, name, phone')
        .eq('id', current.guest_id)
        .eq('tenant_id', auth.tenantId)
        .maybeSingle()
      const phone = validateEnquiryPhone(String(guest?.phone ?? current.phone), false)
      if ('error' in phone) return NextResponse.json({ error: phone.error }, { status: 400 })
      const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, '')
      const template = raw || draftReviewMessage(settings.review_nudge_template, guest?.name, settings.name)
      const message = buildReviewMessage(template, {
        name: (guest?.name || 'there').split(/\s+/)[0],
        tenant_name: settings.name,
        review_link: reviewLink(current.code, base),
      })
      update = { nudged_at: nowIso, nudged_by: userId, nudge_message: message }
      whatsappUrl = getWhatsAppUrl(phone.phone, message)
      break
    }
    case 'undo_nudge':
      if (!canUndoNudge(current, now)) return conflict('The nudge can only be undone within 24 hours')
      update = { nudged_at: null, nudged_by: null, nudge_message: null }
      break
    case 'mark_reviewed':
      if (current.state === 'cancelled' || current.state === 'reviewed') return conflict('This request cannot be marked reviewed')
      update = { reviewed_at: nowIso, reviewed_by: userId, review_source: 'staff' }
      break
    case 'unmark_reviewed':
      if (current.state !== 'reviewed') return conflict('This request is not marked reviewed')
      update = { reviewed_at: null, reviewed_by: null, review_source: null, google_review_id: null }
      break
    case 'skip':
      if (current.state !== 'nudge_due') return conflict('Only a request due a nudge can be skipped')
      update = { closed_at: nowIso }
      break
    case 'cancel':
      if (!canCancelAsk(current, now)) return conflict('An ask can only be undone within 24 hours, before the link is opened')
      update = { cancelled_at: nowIso, cancelled_by: userId }
      break
  }

  const { data: updated, error } = await supabase
    .from('review_requests')
    .update({ ...update, updated_at: nowIso })
    .eq('id', id)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!updated) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

  return NextResponse.json({ request: withState(updated as ReviewRequest, settings), ...(whatsappUrl ? { whatsappUrl } : {}) })
}
