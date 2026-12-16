import { NextRequest, NextResponse } from 'next/server'
import { ApiFailure } from '@/lib/indiaPostBooking'
import { explainError } from '@/lib/indiaPost'
import { verifyToken } from '@/lib/jwt'

// Small helpers shared by the /api/courier/* routes. The token is checked again here (instead of trusting the x-user-*
// headers) so a hand-made header can never make someone an Admin.
async function currentUser(req: NextRequest) {
  const h = req.headers.get('authorization')
  const token = h?.startsWith('Bearer ') ? h.slice(7) : null
  if (!token) return null
  try { return await verifyToken(token) } catch { return null }
}
export const actorName = async (req: NextRequest): Promise<string> => (await currentUser(req))?.fullName || 'system'
export const isAdmin = async (req: NextRequest): Promise<boolean> => (await currentUser(req))?.roleCode === 'ADMIN'

export const forbidden = () => NextResponse.json({ error: 'Only an Admin can change or view the courier settings.' }, { status: 403 })

// Same names the main branch exposes (it uses lib/auth.ts there), so routes can be shared between both.
export async function requireCourierAdmin(req: NextRequest): Promise<{ userName: string } | NextResponse> {
  if (!(await isAdmin(req))) return forbidden()
  return { userName: await actorName(req) }
}
export async function requireCourier(req: NextRequest): Promise<{ userName: string } | NextResponse> {
  return { userName: await actorName(req) }
}

/** One JSON error shape for the UI: { error, problems? } with the right status. */
export function failure(err: unknown, logLabel: string): NextResponse {
  const e = err as ApiFailure
  const message = explainError(err)
  console.error(`[india-post] ${logLabel}:`, message)
  return NextResponse.json({ error: message, problems: e?.problems }, { status: e?.status || 502 })
}
