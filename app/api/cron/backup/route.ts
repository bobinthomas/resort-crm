import { NextResponse } from 'next/server'
import { runNightlyBackup } from '@/lib/nightly-backup'

export const dynamic = 'force-dynamic'

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return request.headers.get('authorization') === `Bearer ${secret}`
}

/** Nightly backup — guests, enquiries, stays, campaign_recipients to R2 + Google Sheet. */
export async function GET(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const run = await runNightlyBackup('scheduled')
  return NextResponse.json(run, { status: run.status === 'failed' ? 500 : 200 })
}
