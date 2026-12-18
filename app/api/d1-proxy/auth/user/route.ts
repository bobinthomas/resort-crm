import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/supabase/d1-shim'

export async function GET(req: NextRequest) {
  const cookieHeader = req.headers.get('cookie')
  const user = await getSessionUser(cookieHeader)

  if (!user) {
    return NextResponse.json({ user: null })
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      user_metadata: {
        tenant_id: user.tenant_id,
        role: user.role,
      },
    },
  })
}
export const runtime = 'nodejs'
