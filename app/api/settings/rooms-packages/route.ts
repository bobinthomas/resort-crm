import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant, requireTenantManager } from '@/lib/api-auth'
import { getD1 } from '@/lib/guest-tags'

const TYPES = ['stay', 'dining', 'wellness', 'event']

/** GET /api/settings/rooms-packages — active rooms & packages for pickers and settings. */
export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { results } = await getD1()
    .prepare('SELECT id, name, type, active FROM rooms_packages WHERE tenant_id = ? ORDER BY type ASC, name COLLATE NOCASE ASC')
    .bind(auth.tenantId)
    .all()
  const items = (results ?? []).map((r: any) => ({ ...r, active: !!r.active }))
  return NextResponse.json({ items, types: TYPES })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const type = String(body?.type ?? 'stay')
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  if (!TYPES.includes(type)) return NextResponse.json({ error: 'Invalid package type' }, { status: 400 })

  const db = getD1()
  const existing = await db
    .prepare('SELECT id FROM rooms_packages WHERE tenant_id = ? AND LOWER(name) = LOWER(?)')
    .bind(auth.tenantId, name)
    .first()
  if (existing) return NextResponse.json({ error: 'That room or package already exists' }, { status: 409 })

  const id = crypto.randomUUID()
  await db
    .prepare('INSERT INTO rooms_packages (id, tenant_id, name, type, active) VALUES (?, ?, ?, ?, 1)')
    .bind(id, auth.tenantId, name, type)
    .run()
  return NextResponse.json({ item: { id, tenant_id: auth.tenantId, name, type, active: true } }, { status: 201 })
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const db = getD1()
  const row = await db.prepare('SELECT * FROM rooms_packages WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).first()
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const name = body.name !== undefined ? String(body.name).trim() : row.name
  const type = body.type !== undefined ? String(body.type) : row.type
  const active = body.active !== undefined ? (body.active ? 1 : 0) : row.active
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  if (!TYPES.includes(type)) return NextResponse.json({ error: 'Invalid package type' }, { status: 400 })

  await db
    .prepare('UPDATE rooms_packages SET name = ?, type = ?, active = ? WHERE id = ? AND tenant_id = ?')
    .bind(name, type, active, id, auth.tenantId)
    .run()
  return NextResponse.json({ item: { id, name, type, active: !!active } })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  await getD1().prepare('DELETE FROM rooms_packages WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).run()
  return NextResponse.json({ ok: true })
}
