import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireTenantManager } from '@/lib/api-auth'
import { getCloudflareContext } from '@opennextjs/cloudflare'

const MAX_BYTES = 2 * 1024 * 1024 // 2MB
const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: 'Missing file' }, { status: 400 })
  }

  const ext = ALLOWED_TYPES[file.type]
  if (!ext) {
    return NextResponse.json({ error: 'Logo must be PNG, JPEG, WebP, or SVG' }, { status: 422 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Logo must be under 2MB' }, { status: 422 })
  }

  const { env } = getCloudflareContext()
  const key = `logos/${auth.tenantId}/${Date.now()}.${ext}`
  const buffer = await file.arrayBuffer()

  await env.ASSETS_BUCKET.put(key, buffer, { httpMetadata: { contentType: file.type } })

  const logoUrl = `/api/assets/${key}`
  const { error } = await supabase.from('tenants').update({ logo_url: logoUrl }).eq('id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true, logo_url: logoUrl })
}

export async function DELETE() {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const { error } = await supabase.from('tenants').update({ logo_url: null }).eq('id', auth.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
