import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant, requireTenantManager } from '@/lib/api-auth'
import { getD1, listTagsWithCounts } from '@/lib/guest-tags'

export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response
  const tags = await listTagsWithCounts(getD1(), auth.tenantId)
  return NextResponse.json({ tags })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const category = body?.category ? String(body.category).trim() : null
  if (!name) return NextResponse.json({ error: 'Tag name is required' }, { status: 400 })

  const db = getD1()
  const existing = await db
    .prepare('SELECT id FROM tags WHERE tenant_id = ? AND LOWER(name) = LOWER(?)')
    .bind(auth.tenantId, name)
    .first()
  if (existing) return NextResponse.json({ error: 'That tag already exists' }, { status: 409 })

  const id = crypto.randomUUID()
  await db.prepare('INSERT INTO tags (id, tenant_id, name, category) VALUES (?, ?, ?, ?)').bind(id, auth.tenantId, name, category).run()
  return NextResponse.json({ tag: { id, name, category, guest_count: 0 } }, { status: 201 })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  await getD1().prepare('DELETE FROM tags WHERE id = ? AND tenant_id = ?').bind(id, auth.tenantId).run()
  return NextResponse.json({ ok: true })
}
