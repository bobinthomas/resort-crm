import { NextResponse } from 'next/server'
import { processCampaignsForTenant, getD1 } from '@/lib/campaign-sender'

export const dynamic = 'force-dynamic'

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = request.headers.get('authorization')
  if (auth === `Bearer ${secret}`) return true
  const { searchParams } = new URL(request.url)
  return searchParams.get('secret') === secret
}

/**
 * Campaign sender — every 15 minutes. For each tenant with scheduled/sending
 * campaigns, sends queued recipients up to the daily cap inside the send window.
 * GET /api/cron/campaigns — Authorization: Bearer CRON_SECRET
 */
export async function GET(request: Request) {
  if (!authorize(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getD1()
  const { results } = await db
    .prepare(
      `SELECT DISTINCT tenant_id FROM campaigns WHERE status IN ('scheduled', 'sending')`
    )
    .all()

  const results_out = []
  for (const row of results ?? []) {
    try {
      results_out.push(await processCampaignsForTenant(db, row.tenant_id, Date.now()))
    } catch (e) {
      console.error('[cron/campaigns] tenant failed', row.tenant_id, e)
      results_out.push({ tenantId: row.tenant_id, error: e instanceof Error ? e.message : String(e) })
    }
  }
  return NextResponse.json({ ok: true, tenants: results_out.length, results: results_out })
}
