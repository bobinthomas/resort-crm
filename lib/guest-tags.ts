import { getCloudflareContext } from '@opennextjs/cloudflare'

/** Server-only helpers for the tags / guest_tags tables (raw D1; every query filters tenant_id). */

export function getD1(): any {
  return (getCloudflareContext().env as any).DB
}

export async function listTagsWithCounts(db: any, tenantId: string): Promise<{ id: string; name: string; category: string | null; guest_count: number }[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.name, t.category, COUNT(gt.guest_id) AS guest_count
       FROM tags t
       LEFT JOIN guest_tags gt ON gt.tag_id = t.id AND gt.tenant_id = t.tenant_id
       WHERE t.tenant_id = ?
       GROUP BY t.id
       ORDER BY t.name COLLATE NOCASE ASC`
    )
    .bind(tenantId)
    .all()
  return (results ?? []).map((r: any) => ({ ...r, guest_count: Number(r.guest_count) || 0 }))
}

export async function ensureTags(db: any, tenantId: string, names: string[], category: string | null = null): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const { results } = await db.prepare('SELECT id, name FROM tags WHERE tenant_id = ?').bind(tenantId).all()
  for (const row of results ?? []) map.set(String(row.name).toLowerCase(), row.id)
  for (const raw of names) {
    const name = raw.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (map.has(key)) continue
    const id = crypto.randomUUID()
    await db
      .prepare('INSERT OR IGNORE INTO tags (id, tenant_id, name, category) VALUES (?, ?, ?, ?)')
      .bind(id, tenantId, name, category)
      .run()
    map.set(key, id)
  }
  return map
}

export async function getGuestTagNames(db: any, tenantId: string, guestId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT t.name FROM guest_tags gt JOIN tags t ON t.id = gt.tag_id AND t.tenant_id = gt.tenant_id
       WHERE gt.tenant_id = ? AND gt.guest_id = ? ORDER BY t.name COLLATE NOCASE ASC`
    )
    .bind(tenantId, guestId)
    .all()
  return (results ?? []).map((r: any) => String(r.name))
}

export async function setGuestTags(db: any, tenantId: string, guestId: string, names: string[]): Promise<string[]> {
  const clean = [...new Set(names.map((n) => n.trim()).filter(Boolean))]
  const tagMap = await ensureTags(db, tenantId, clean)
  await db.prepare('DELETE FROM guest_tags WHERE tenant_id = ? AND guest_id = ?').bind(tenantId, guestId).run()
  for (const name of clean) {
    const tagId = tagMap.get(name.toLowerCase())
    if (!tagId) continue
    await db
      .prepare('INSERT OR IGNORE INTO guest_tags (tenant_id, guest_id, tag_id) VALUES (?, ?, ?)')
      .bind(tenantId, guestId, tagId)
      .run()
  }
  return getGuestTagNames(db, tenantId, guestId)
}

export async function addGuestTags(db: any, tenantId: string, guestId: string, names: string[]): Promise<void> {
  const clean = [...new Set(names.map((n) => n.trim()).filter(Boolean))]
  if (clean.length === 0) return
  const tagMap = await ensureTags(db, tenantId, clean)
  for (const name of clean) {
    const tagId = tagMap.get(name.toLowerCase())
    if (!tagId) continue
    await db
      .prepare('INSERT OR IGNORE INTO guest_tags (tenant_id, guest_id, tag_id) VALUES (?, ?, ?)')
      .bind(tenantId, guestId, tagId)
      .run()
  }
}
