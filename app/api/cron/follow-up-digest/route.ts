import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email'
import { countEnquiriesDueForFollowUp } from '@/lib/enquiry-follow-up'
import { toTenantSettings } from '@/lib/settings'
import { countNudgeDue, countReadyToAsk, getD1 } from '@/lib/review-requests-server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const MIN_HOURS_BETWEEN_DIGESTS = 18

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = request.headers.get('authorization')
  if (auth === `Bearer ${secret}`) return true
  const { searchParams } = new URL(request.url)
  return searchParams.get('secret') === secret
}

/**
 * Daily digest — emails tenants that set `digest_email` when they have
 * enquiries due for follow-up or review nudges due.
 * GET /api/cron/follow-up-digest — Authorization: Bearer CRON_SECRET
 */
export async function GET(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    console.error('[cron/follow-up-digest]', e)
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 503 })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  const now = Date.now()

  const { data: tenants, error: tErr } = await admin
    .from('tenants')
    .select('*')
    .not('digest_email', 'is', null)
    .neq('digest_email', '')

  if (tErr) {
    console.error('[cron/follow-up-digest] tenants', tErr)
    return NextResponse.json({ error: tErr.message }, { status: 500 })
  }

  const sent: string[] = []
  const skipped: string[] = []

  for (const row of tenants ?? []) {
    if (row.digest_enabled === false || row.digest_enabled === 0) {
      skipped.push(`${row.id}:disabled`)
      continue
    }

    const email = (row.digest_email as string)?.trim()
    if (!email?.includes('@')) {
      skipped.push(`${row.id}:no-email`)
      continue
    }

    const last = row.digest_last_sent_at ? new Date(row.digest_last_sent_at as string).getTime() : 0
    if (last && now - last < MIN_HOURS_BETWEEN_DIGESTS * 3600 * 1000) {
      skipped.push(`${row.id}:throttle`)
      continue
    }

    const { data: contacted, error: eErr } = await admin
      .from('enquiries')
      .select('status, follow_up_due_at, last_contacted_at, received_at, created_at')
      .eq('tenant_id', row.id)
      .in('status', ['contacted', 'follow_up'])

    if (eErr) {
      console.error('[cron/follow-up-digest] enquiries', eErr)
      continue
    }

    const due = countEnquiriesDueForFollowUp(contacted ?? [])

    const settings = toTenantSettings(row)
    let nudgesDue = 0
    let readyToAsk = 0
    if (settings.reviews_enabled) {
      try {
        const db = getD1()
        nudgesDue = await countNudgeDue(db, row.id, settings, now)
        readyToAsk = await countReadyToAsk(db, row.id, now)
      } catch (e) {
        console.error('[cron/follow-up-digest] reviews', e)
      }
    }

    if (due === 0 && nudgesDue === 0) {
      skipped.push(`${row.id}:no-due`)
      continue
    }

    const tenantName = (row.name as string) || 'Your resort'
    const enquiriesPart = `${due} enquir${due === 1 ? 'y' : 'ies'}`
    const nudgesPart = `${nudgesDue} review nudge${nudgesDue === 1 ? '' : 's'}`
    const subject =
      due > 0 && nudgesDue > 0
        ? `${enquiriesPart} and ${nudgesPart} due · ${tenantName}`
        : nudgesDue > 0
          ? `${nudgesPart} due · ${tenantName}`
          : `${enquiriesPart} due for follow-up — ${tenantName}`
    const reviewLines = [
      nudgesDue > 0 ? `${nudgesDue} guest${nudgesDue === 1 ? ' is' : 's are'} due a review nudge.` : null,
      readyToAsk > 0 ? `${readyToAsk} checked-out stay${readyToAsk === 1 ? ' is' : 's are'} ready to ask.` : null,
    ].filter(Boolean)
    const html = `
      <p>Good morning,</p>
      ${
        due > 0
          ? `<p><strong>${due}</strong> enquir${due === 1 ? 'y is' : 'ies are'} in "Contacted" and ${due === 1 ? 'needs' : 'need'} a follow-up (deadline passed or no contact in 24h+).</p>
      <p><a href="${appUrl}/enquiries">Open enquiries in ResortFlow</a></p>`
          : ''
      }
      ${reviewLines.length > 0 ? `<p>${reviewLines.join(' ')}</p>\n      <p><a href="${appUrl}/reviews">Open Google reviews in ResortFlow</a></p>` : ''}
      <p style="color:#666;font-size:12px">You receive this because <code>digest_email</code> is set for your property. Clear it in the app to stop.</p>
    `

    const mail = await sendEmail({ to: [email], subject, html })
    if (!mail.ok) {
      skipped.push(`${row.id}:email-${mail.error}`)
      continue
    }

    await admin.from('tenants').update({ digest_last_sent_at: new Date().toISOString() }).eq('id', row.id)
    sent.push(`${row.id}:${email}`)
  }

  return NextResponse.json({ sent, skipped })
}
