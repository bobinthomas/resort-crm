import type { CampaignChannel, Guest, SegmentFilter } from '@/types'
import { isEmailReachable, isWhatsAppReachable } from '@/lib/utils'

export type SegmentGuest = Guest & {
  tags: string[]
  last_check_out: string | null
  stay_count: number
}

export function normalizeSegmentFilter(raw: unknown): SegmentFilter {
  let obj: any = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      obj = {}
    }
  }
  if (!obj || typeof obj !== 'object') return {}
  const out: SegmentFilter = {}
  if (Array.isArray(obj.tags)) {
    const tags: string[] = obj.tags.map((t: unknown) => String(t ?? '').trim()).filter((t: string) => !!t)
    if (tags.length) out.tags = [...new Set(tags)]
  }
  if (typeof obj.guest_type === 'string' && obj.guest_type.trim()) out.guest_type = obj.guest_type.trim() as SegmentFilter['guest_type']
  if (obj.opt_in === 'whatsapp' || obj.opt_in === 'email') out.opt_in = obj.opt_in
  if (typeof obj.stayed_before === 'boolean') out.stayed_before = obj.stayed_before
  for (const key of ['last_stay_before', 'last_stay_after', 'created_after'] as const) {
    const v = obj[key]
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) out[key] = v
  }
  return out
}

/** Load guests for a tenant with their tag names and stay summary (raw SQL; tenant-filtered). */
export async function loadSegmentGuests(db: any, tenantId: string): Promise<SegmentGuest[]> {
  const [guestRes, tagRes, stayRes] = await Promise.all([
    db.prepare('SELECT * FROM guests WHERE tenant_id = ? ORDER BY name ASC').bind(tenantId).all(),
    db
      .prepare(
        `SELECT gt.guest_id, t.name FROM guest_tags gt
         JOIN tags t ON t.id = gt.tag_id AND t.tenant_id = gt.tenant_id
         WHERE gt.tenant_id = ?`
      )
      .bind(tenantId)
      .all(),
    db
      .prepare(
        `SELECT guest_id, COUNT(*) AS stay_count, MAX(check_out_date) AS last_check_out
         FROM stays WHERE tenant_id = ? AND status != 'cancelled'
         GROUP BY guest_id`
      )
      .bind(tenantId)
      .all(),
  ])

  const tagMap = new Map<string, string[]>()
  for (const row of tagRes.results ?? []) {
    const list = tagMap.get(row.guest_id) ?? []
    list.push(row.name)
    tagMap.set(row.guest_id, list)
  }
  const stayMap = new Map<string, { count: number; last: string | null }>()
  for (const row of stayRes.results ?? []) {
    stayMap.set(row.guest_id, { count: Number(row.stay_count) || 0, last: row.last_check_out ?? null })
  }

  return (guestRes.results ?? []).map((g: any) => {
    const stay = stayMap.get(g.id)
    return {
      ...g,
      whatsapp_opt_in: !!g.whatsapp_opt_in,
      email_opt_in: !!g.email_opt_in,
      tags: tagMap.get(g.id) ?? [],
      stay_count: stay?.count ?? 0,
      last_check_out: stay?.last ?? null,
    } as SegmentGuest
  })
}

export function matchesSegment(guest: SegmentGuest, filter: SegmentFilter): boolean {
  if (filter.tags && filter.tags.length > 0) {
    const have = new Set(guest.tags.map((t) => t.toLowerCase()))
    if (!filter.tags.every((t) => have.has(t.toLowerCase()))) return false
  }
  if (filter.guest_type && guest.guest_type !== filter.guest_type) return false

  if (filter.opt_in === 'whatsapp') {
    if (!isWhatsAppReachable(guest)) return false
  } else if (filter.opt_in === 'email') {
    if (!isEmailReachable(guest)) return false
  } else if (guest.unsubscribed_at) {
    return false
  }

  if (filter.stayed_before === true && guest.stay_count <= 0) return false
  if (filter.stayed_before === false && guest.stay_count > 0) return false

  if (filter.last_stay_before) {
    if (!guest.last_check_out || guest.last_check_out >= filter.last_stay_before) return false
  }
  if (filter.last_stay_after) {
    if (!guest.last_check_out || guest.last_check_out < filter.last_stay_after) return false
  }
  if (filter.created_after) {
    const created = new Date(guest.created_at)
    if (Number.isNaN(created.getTime()) || created < new Date(`${filter.created_after}T00:00:00`)) return false
  }
  return true
}

export function filterSegmentGuests(guests: SegmentGuest[], filter: SegmentFilter): SegmentGuest[] {
  return guests.filter((g) => matchesSegment(g, filter))
}

/** Channel address for a recipient, or the reason they cannot be contacted on that channel. */
export function channelRecipient(guest: SegmentGuest | Guest, channel: CampaignChannel): { ok: true; address: string } | { ok: false; reason: string } {
  if (guest.unsubscribed_at) return { ok: false, reason: 'Guest unsubscribed' }
  if (channel === 'whatsapp') {
    if (!guest.whatsapp_opt_in) return { ok: false, reason: 'No WhatsApp opt-in' }
    if (!guest.phone) return { ok: false, reason: 'No phone number' }
    return { ok: true, address: guest.phone }
  }
  if (!guest.email_opt_in) return { ok: false, reason: 'No email opt-in' }
  if (!guest.email || !guest.email.includes('@')) return { ok: false, reason: 'No email address' }
  return { ok: true, address: guest.email }
}

export function describeSegment(filter: SegmentFilter): string {
  const parts: string[] = []
  if (filter.tags?.length) parts.push(`Tags: ${filter.tags.join(', ')}`)
  if (filter.guest_type) parts.push(`Type: ${filter.guest_type}`)
  if (filter.opt_in) parts.push(`Opted in on ${filter.opt_in}`)
  if (filter.stayed_before === true) parts.push('Stayed before')
  if (filter.stayed_before === false) parts.push('Never stayed')
  if (filter.last_stay_before) parts.push(`Last stay before ${filter.last_stay_before}`)
  if (filter.last_stay_after) parts.push(`Last stay after ${filter.last_stay_after}`)
  if (filter.created_after) parts.push(`Added after ${filter.created_after}`)
  return parts.join(' · ') || 'All guests'
}
