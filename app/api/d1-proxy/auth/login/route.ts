import { NextRequest, NextResponse } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { executeD1Query, signToken } from '@/lib/supabase/d1-shim'

async function hashPassword(password: string, salt: string) {
  const encoder = new TextEncoder()
  const data = encoder.encode(password + salt)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()
    const { env } = getCloudflareContext()
    const db = (env as any).DB

    // Retrieve user by email (bypass RLS since it's auth check)
    const userRows = await executeD1Query(
      db,
      {
        table: 'users',
        method: 'select',
        selectCols: '*',
        insertData: null,
        updateData: null,
        filters: [{ col: 'email', op: 'eq', val: email }],
        orders: [],
        singleFlag: false,
        maybeSingleFlag: false,
      },
      true,
      null,
      null
    )

    const user = userRows?.[0]
    if (!user) {
      return NextResponse.json({ message: 'Invalid email or password.' }, { status: 400 })
    }

    // Verify Password Hash
    const hashed = await hashPassword(password, user.salt)
    if (hashed !== user.password_hash) {
      return NextResponse.json({ message: 'Invalid email or password.' }, { status: 400 })
    }

    // Get linked profile and clinic ID
    const profileRows = await executeD1Query(
      db,
      {
        table: 'profiles',
        method: 'select',
        selectCols: 'tenant_id, role',
        insertData: null,
        updateData: null,
        filters: [{ col: 'id', op: 'eq', val: user.id }],
        orders: [],
        singleFlag: false,
        maybeSingleFlag: false,
      },
      true,
      null,
      null
    )

    const profile = profileRows?.[0]
    if (!profile) {
      return NextResponse.json({ message: 'User profile not set up yet.' }, { status: 400 })
    }

    // Create Cookie Payload
    const sessionData = {
      id: user.id,
      email: user.email,
      tenant_id: profile.tenant_id,
      role: profile.role,
    }

    const token = await signToken(JSON.stringify(sessionData))

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        user_metadata: {
          tenant_id: profile.tenant_id,
          role: profile.role,
        },
      },
    })

    // Set Session Cookie (HTTPOnly, SameSite lax, 30 days). Secure only in production so local HTTP dev works.
    response.cookies.set('rf_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days
    })

    return response
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Login Error' }, { status: 500 })
  }
}
export const runtime = 'nodejs'
