import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { normalizeSegmentFilter } from '@/lib/segments'

export async function GET() {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const { data, error } = await supabase
    .from('saved_segments')
    .select('*')
    .eq('tenant_id', auth.tenantId)
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({
    segments: (data ?? []).map((s: any) => ({ ...s, filter_json: normalizeSegmentFilter(s.filter_json) })),
  })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return NextResponse.json({ error: 'Segment name is required' }, { status: 400 })
  const filter = normalizeSegmentFilter(body?.filter ?? body?.filter_json ?? {})

  const { data, error } = await supabase
    .from('saved_segments')
    .insert({ tenant_id: auth.tenantId, name, filter_json: filter, created_by: auth.user.id })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ segment: { ...data, filter_json: filter } }, { status: 201 })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const { error } = await supabase.from('saved_segments').delete().eq('id', id).eq('tenant_id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
