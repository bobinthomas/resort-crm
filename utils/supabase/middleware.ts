import { NextResponse, type NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/supabase/d1-shim'

/**
 * Refreshes the user session in middleware and returns the response with cookies applied.
 */
export async function updateSession(request: NextRequest) {
  const supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const cookieHeader = request.headers.get('cookie')
  const sessionUser = await getSessionUser(cookieHeader)

  let user = null
  if (sessionUser) {
    user = {
      id: sessionUser.id,
      email: sessionUser.email,
      user_metadata: {
        tenant_id: sessionUser.tenant_id,
        role: sessionUser.role,
      },
    }
  }

  return { supabaseResponse, user }
}
