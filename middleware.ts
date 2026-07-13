import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/jwt'

// Routes that don't need a token
const PUBLIC_API_ROUTES = ['/api/users/login']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Only guard /api/* routes
  if (!pathname.startsWith('/api/')) return NextResponse.next()

  // Allow public routes through
  if (PUBLIC_API_ROUTES.some((r) => pathname === r)) return NextResponse.next()

  // Also allow cron routes if they have the correct CRON_SECRET header
  const CRON_ROUTES = ['/api/cron/expiry-check', '/api/cron/approval-check']
  if (CRON_ROUTES.includes(pathname)) {
    const cronAuth = req.headers.get('Authorization')
    if (!process.env.CRON_SECRET || cronAuth !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.next()
  }

  // Verify Bearer token
  const authHeader = req.headers.get('Authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

  if (!token) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const payload = await verifyToken(token)
    // Forward user info to route handler via request headers
    const requestHeaders = new Headers(req.headers)
    
    if (payload.id) requestHeaders.set('x-user-id', String(payload.id))
    if (payload.fullName) {
      // Safe encode to prevent invalid header characters
      requestHeaders.set('x-user-name', encodeURIComponent(String(payload.fullName)))
    }
    if (payload.roleCode) requestHeaders.set('x-user-role', String(payload.roleCode))

    return NextResponse.next({ request: { headers: requestHeaders } })
  } catch {
    return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 })
  }
}

export const config = {
  matcher: '/api/:path*',
}
