import { NextRequest, NextResponse } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { executeD1Query, getSessionUser } from '@/lib/supabase/d1-shim'

export async function POST(req: NextRequest) {
  try {
    const cookieHeader = req.headers.get('cookie')
    const user = await getSessionUser(cookieHeader)

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized session.' }, { status: 401 })
    }

    const state = await req.json()
    const { env } = getCloudflareContext()
    const db = (env as any).DB

    const data = await executeD1Query(db, state, false, user.tenant_id, user.id)
    return NextResponse.json({ data, error: null })
  } catch (err: any) {
    return NextResponse.json(
      { data: null, error: { message: err.message || 'D1 Proxy Error' } },
      { status: 500 }
    )
  }
}
export const runtime = 'nodejs'
