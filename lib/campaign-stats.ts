export type CampaignStats = {
  total: number
  queued: number
  sent: number
  delivered: number
  engaged: number
  replied: number
  followup_created: number
  failed: number
  opted_out: number
}

/** Funnel counts from campaign_recipients rows. */
export function statsFromRecipients(rows: any[]): CampaignStats {
  const stats: CampaignStats = {
    total: rows.length,
    queued: 0,
    sent: 0,
    delivered: 0,
    engaged: 0,
    replied: 0,
    followup_created: 0,
    failed: 0,
    opted_out: 0,
  }
  for (const r of rows) {
    if (r.status === 'queued') stats.queued++
    if (r.status === 'failed') stats.failed++
    if (r.status === 'opted_out') stats.opted_out++
    if (r.status === 'sent' || r.status === 'delivered' || r.status === 'read') stats.sent++
    const delivered =
      !!r.delivered_at || ['delivered', 'read'].includes(r.status) || !!r.opened_at || !!r.clicked_at || !!r.replied_at
    if (delivered) stats.delivered++
    const engaged = r.status === 'read' || !!r.opened_at || !!r.clicked_at
    if (engaged) stats.engaged++
    if (r.replied_at) stats.replied++
    if (r.followup_enquiry_id) stats.followup_created++
  }
  return stats
}
