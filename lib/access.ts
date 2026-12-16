import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

// The caller's id comes from the verified token (middleware.ts sets x-user-id). Their role is re-read from the
// database, not trusted from the token, so a demoted Admin loses admin rights immediately.
export async function callerIsAdmin(req: NextRequest): Promise<boolean> {
  const id = req.headers.get('x-user-id')
  if (!id) return false
  const rows = await query<{ roleCode: string; isActive: number }>(`SELECT roleCode, isActive FROM user WHERE id = ? AND isDeleted = 0`, [id])
  return rows.length > 0 && !!rows[0].isActive && rows[0].roleCode === 'ADMIN'
}

// Returns a 403 response when the caller is not an Admin, otherwise null (carry on).
export async function requireAdminOnly(req: NextRequest): Promise<NextResponse | null> {
  return (await callerIsAdmin(req)) ? null : NextResponse.json({ error: 'Only an Admin can do this.' }, { status: 403 })
}

// ---- action permissions (create / edit / delete / view / download / upload / approve / archive) ----
// Same rule as the screens (src/utils/permissions.ts hasPerm): Admin always; otherwise the user's own saved list
// if they have one, else their role's list. Read fresh from the database on every call.
export async function userHasPerm(userId: string | null, ...anyOf: string[]): Promise<boolean> {
  if (!userId) return false
  const rows = await query<{ roleCode: string; isActive: number; customPermissions: string | null }>(
    `SELECT roleCode, isActive, customPermissions FROM user WHERE id = ? AND isDeleted = 0`, [userId])
  if (!rows.length || !rows[0].isActive) return false
  const u = rows[0]
  if (u.roleCode === 'ADMIN') return true
  let list: string[] | null = null
  if (u.customPermissions) { try { const p = JSON.parse(u.customPermissions); if (Array.isArray(p)) list = p } catch { /* fall back to the role */ } }
  if (!list) {
    const r = await query<{ metadata: string | null }>(`SELECT metadata FROM masterdata WHERE code = ? AND groupCode = 'ROLES' AND isDeleted = 0`, [u.roleCode])
    try { const p = JSON.parse(r[0]?.metadata || '[]'); list = Array.isArray(p) ? p : [] } catch { list = [] }
  }
  return anyOf.some(p => list!.includes(p))
}

// 403 unless the caller has at least one of the given permissions.
export async function requirePerm(req: NextRequest, ...anyOf: string[]): Promise<NextResponse | null> {
  if (await userHasPerm(req.headers.get('x-user-id'), ...anyOf)) return null
  return NextResponse.json({ error: `You do not have the "${anyOf[0]}" permission for this.` }, { status: 403 })
}
