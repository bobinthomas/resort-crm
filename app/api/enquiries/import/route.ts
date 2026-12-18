import { createClient } from '@/lib/supabase/server'
import { normalizeEnquiryImportRow } from '@/lib/import-normalize'
import { requireAuthTenant } from '@/lib/api-auth'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const body = await request.json()
  const rawRows = body.rows
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return NextResponse.json({ error: 'Body must include rows: [...]' }, { status: 400 })
  }

  const rows = rawRows
    .map((r) => normalizeEnquiryImportRow(r as Record<string, unknown>))
    .filter((r) => r.guest_name && r.phone)

  if (rows.length === 0) {
    return NextResponse.json(
      { error: 'No valid rows. Need columns like Name / guest_name and Phone / mobile.' },
      { status: 400 }
    )
  }

  const insert = rows.map((r) => ({
    tenant_id: auth.tenantId,
    guest_name: r.guest_name,
    phone: r.phone,
    source: r.source,
    status: r.status,
    notes: r.notes ?? null,
    lost_reason: r.lost_reason ?? null,
    room_or_package_interest: r.room_or_package_interest ?? null,
    check_in_date: r.check_in_date ?? null,
    check_out_date: r.check_out_date ?? null,
    party_size: r.party_size ?? null,
    ...(r.received_at ? { received_at: r.received_at } : {}),
  }))

  const { data, error } = await supabase.from('enquiries').insert(insert).select('id')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ inserted: data?.length ?? 0 })
}
