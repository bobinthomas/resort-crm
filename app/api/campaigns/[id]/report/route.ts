import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantRole } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'
import { statsFromRecipients } from '@/lib/campaign-stats'

/**
 * GET /api/campaigns/[id]/report — funnel: Sent → Delivered → Engaged (Read/Open/Click)
 * → Replied → Follow-up created, plus the recipient list.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const auth = await requireTenantRole(supabase, ['manager', 'sales'])
  if (!auth.ok) return auth.response

  const db = getD1()
  const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).first()
  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })

  const recipientRes = await db
    .prepare(
      `SELECT r.*, g.name AS guest_name, g.phone AS guest_phone, g.email AS guest_email
       FROM campaign_recipients r
       LEFT JOIN guests g ON g.id = r.guest_id AND g.tenant_id = r.tenant_id
       WHERE r.campaign_id = ? AND r.tenant_id = ?
       ORDER BY (r.replied_at IS NOT NULL) DESC, r.queued_at ASC`
    )
    .bind(id, auth.tenantId)
    .all()

  const recipients = recipientRes.results ?? []
  const stats = statsFromRecipients(recipients)

  const funnel = [
    { key: 'sent', label: 'Sent', count: stats.sent },
    { key: 'delivered', label: 'Delivered', count: stats.delivered },
    { key: 'engaged', label: campaign.channel === 'email' ? 'Engaged (open/click)' : 'Engaged (read)', count: stats.engaged },
    { key: 'replied', label: 'Replied', count: stats.replied },
    { key: 'followup_created', label: 'Follow-up created', count: stats.followup_created },
  ]

  const creative = campaign.creative_id
    ? await db.prepare('SELECT * FROM campaign_creatives WHERE id = ? AND tenant_id = ?').bind(campaign.creative_id, auth.tenantId).first()
    : null

  return NextResponse.json({ campaign, creative: creative ?? null, stats, funnel, recipients })
}
