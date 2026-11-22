import { NextRequest, NextResponse } from 'next/server'
import { ApiFailure } from '@/lib/indiaPostBooking'
import { explainError } from '@/lib/indiaPost'
import { requireAdmin, requirePermission, type AuthContext } from '@/lib/auth'

// Courier APIs use the app's own server-side RBAC (lib/auth.ts): shipments need the "courier" tab permission
// (Roles & Permissions), the account settings need an Admin.
export const requireCourier = (req: NextRequest): Promise<AuthContext | NextResponse> => requirePermission(req, 'tab:courier')
export const requireCourierAdmin = (req: NextRequest): Promise<AuthContext | NextResponse> => requireAdmin(req)

/** One JSON error shape for the UI: { error, problems? } with the right status. */
export function failure(err: unknown, logLabel: string): NextResponse {
  const e = err as ApiFailure
  const message = explainError(err)
  console.error(`[india-post] ${logLabel}:`, message)
  return NextResponse.json({ error: message, problems: e?.problems }, { status: e?.status || 502 })
}
