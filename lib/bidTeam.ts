import { query } from '@/lib/db'

export interface TeamRow { id: string; bidId: string; userId: string; userName: string; position: number; status: 'waiting' | 'active' | 'done'; startedOn: string | null; doneOn: string | null; note: string | null }

export const getTeam = (bidId: string) =>
  query<TeamRow>(`SELECT * FROM bid_team WHERE bidId = ? ORDER BY position ASC`, [bidId])

// The bid's "assigned to" text always follows whoever is active, so reminders, My tasks and chat tagging keep working.
export async function syncAssignee(bidId: string): Promise<void> {
  const active = await query<{ userName: string }>(`SELECT userName FROM bid_team WHERE bidId = ? AND status = 'active' ORDER BY position`, [bidId])
  if (active.length) await query(`UPDATE biddocument SET uploadedBy = ? WHERE id = ?`, [active.map(a => a.userName).join(', '), bidId])
}

export async function notifyUser(userId: string, title: string, message: string, bidId: string): Promise<void> {
  await query(
    `INSERT INTO notification (id, title, message, type, isRead, createdOn, userId, link) VALUES (?, ?, ?, 'info', 0, NOW(), ?, ?)`,
    [crypto.randomUUID(), title, message, userId, `/saved-bids?bid=${bidId}`]
  ).catch(err => console.error('Team notification failed:', err))
}

export async function bidLabel(bidId: string): Promise<string> {
  const [b] = await query<{ title: string; gemOrderId: string | null }>(`SELECT title, gemOrderId FROM biddocument WHERE id = ?`, [bidId])
  return b?.gemOrderId || b?.title || 'a bid'
}
