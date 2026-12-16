import { query } from './db'

// User ids behind a bid's "assigned to" text ("A, B" / "All Users"). Used to send reminders to the right people only.
export async function assigneeIds(uploadedBy: string | null | undefined): Promise<string[]> {
  const names = (uploadedBy || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  if (!names.length) return []
  const users = await query<{ id: string; username: string; fullName: string }>(`SELECT id, username, fullName FROM user WHERE isActive = 1 AND isDeleted = 0`)
  if (names.includes('all users')) return users.map(u => u.id)
  return users.filter(u => names.includes((u.fullName || '').toLowerCase()) || names.includes((u.username || '').toLowerCase())).map(u => u.id)
}
