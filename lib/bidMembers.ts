import { query } from '@/lib/db'

export interface BidMember { id: string; name: string; roleId: string; reason: 'assigned' | 'admin' }

// Who is "in" a bid: the users it is assigned to (names stored in biddocument.uploadedBy, "All Users" = everyone)
// plus every active Admin. Only these people can be tagged in the bid's chat.
export async function getBidMembers(bidId: string): Promise<BidMember[] | null> {
  const bids = await query<{ uploadedBy: string | null }>(`SELECT uploadedBy FROM biddocument WHERE id = ? AND isDeleted = 0`, [bidId])
  if (!bids.length) return null
  const assigned = (bids[0].uploadedBy || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  const everyone = assigned.includes('all users')
  const users = await query<{ id: string; username: string; fullName: string; roleCode: string }>(
    `SELECT id, username, fullName, roleCode FROM user WHERE isActive = 1 AND isDeleted = 0 ORDER BY fullName`
  )
  const out: BidMember[] = []
  for (const u of users) {
    const name = u.fullName || u.username
    const isAssigned = everyone || assigned.includes(name.toLowerCase()) || assigned.includes((u.username || '').toLowerCase())
    const isAdmin = u.roleCode === 'ADMIN'
    if (isAssigned || isAdmin) out.push({ id: u.id, name, roleId: u.roleCode, reason: isAssigned ? 'assigned' : 'admin' })
  }
  return out
}
