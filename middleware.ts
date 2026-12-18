import { updateSession } from '@/utils/supabase/middleware'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  /** Public API routes, webhooks, & service workers do not require session refresh */
  if (
    pathname === '/sw-push.js' ||
    pathname.startsWith('/api/webhooks/') ||
    pathname.startsWith('/api/cron/') ||
    pathname.startsWith('/api/push/vapid-public') ||
    pathname.startsWith('/api/d1-proxy/auth/') ||
    pathname.startsWith('/api/public/') ||
    pathname.startsWith('/api/unsubscribe/') ||
    pathname.startsWith('/api/assets/') ||
    // Tracked Google review links sent to guests (app/r/[code])
    pathname.startsWith('/r/') ||
    request.headers.has('x-webhook-secret')
  ) {
    return NextResponse.next()
  }

  const { supabaseResponse, user } = await updateSession(request)

  const isAuthPage = pathname.startsWith('/login')

  if (!user && !isAuthPage) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
