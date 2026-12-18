import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { parseAlertEmailList, sendEmail } from '@/lib/email'
import { sendPushToTenant } from '@/lib/push-notify'
import { requireAuthTenant } from '@/lib/api-auth'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** POST /api/stays/[id]/alerts/cancelled — alert the team when a confirmed stay is cancelled. */
export async function POST(_request: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data: stayRow, error } = await supabase
    .from('stays')
    .select('id, tenant_id, check_in_date, check_out_date, status, guest:guests(name, phone), tenant:tenants(name)')
    .eq('id', id)
    .single()

  if (error || !stayRow) return NextResponse.json({ error: 'Stay not found' }, { status: 404 })
  if (stayRow.tenant_id !== auth.tenantId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (stayRow.status !== 'cancelled') {
    return NextResponse.json({ error: 'Stay is not cancelled' }, { status: 400 })
  }

  const guest = stayRow.guest as { name?: string; phone?: string } | null
  const tenant = stayRow.tenant as { name?: string } | null
  const tenantName = tenant?.name ?? 'Resort'
  const guestLine = guest?.name ? `${guest.name}${guest.phone ? ` (${guest.phone})` : ''}` : 'Unknown guest'
  const when = `${stayRow.check_in_date} → ${stayRow.check_out_date}`

  const subject = `[ResortFlow] Stay cancelled: ${guestLine}`
  const html = `
    <p><strong>${tenantName}</strong> — stay cancellation alert</p>
    <p><strong>Guest:</strong> ${guestLine}</p>
    <p><strong>Dates:</strong> ${when}</p>
    <p>Please follow up with the guest as needed.</p>
  `

  const emails = parseAlertEmailList()
  const emailResult =
    emails.length > 0
      ? await sendEmail({ to: emails, subject, html })
      : { ok: false as const, error: 'No NO_SHOW_ALERT_EMAILS configured' }

  let pushResult = { sent: 0, errors: [] as string[] }
  try {
    pushResult = await sendPushToTenant(auth.tenantId, {
      title: 'Stay cancelled',
      body: `${guestLine} — ${when}`,
      url: '/stays',
    })
  } catch (e) {
    pushResult = { sent: 0, errors: [String(e)] }
  }

  return NextResponse.json({
    ok: true,
    email: emailResult.ok ? 'sent' : emailResult.error,
    push: { sent: pushResult.sent, errors: pushResult.errors.length ? pushResult.errors : undefined },
  })
}
