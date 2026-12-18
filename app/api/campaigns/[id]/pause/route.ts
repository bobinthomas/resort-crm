import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantRole } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'

/** POST /api/campaigns/[id]/pause — stop a scheduled/sending campaign; queued recipients are kept. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const db = getD1()
  const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).first()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
  if (!['scheduled', 'sending'].includes(campaign.status)) {
    return NextResponse.json({ error: 'Only scheduled or sending campaigns can be paused' }, { status: 409 })
  }

  await db
    .prepare(`UPDATE campaigns SET status = 'paused', updated_at = ? WHERE id = ? AND tenant_id = ?`)
    .bind(new Date().toISOString(), id, auth.tenantId)
    .run()
  return NextResponse.json({ ok: true, status: 'paused' })
}
