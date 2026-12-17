import { NextRequest, NextResponse } from 'next/server'
import { query } from './db'
import { getAutomation } from './automationSettings'
import { callerIsAdmin, userHasPerm } from './access'

// "Documents of a bid become view-only N days before it ends" (Settings > Automation). Returns an error response when
// the bid is locked for this caller, otherwise null. No bid, no end date, or the rule switched off = never locked.
export async function checkBidLock(req: NextRequest, bidId: string | null | undefined): Promise<NextResponse | null> {
  if (!bidId) return null
  const s = (await getAutomation()).uploadLock
  if (!s.enabled) return null
  const [b] = await query<{ bidEndDate: string | null }>(`SELECT bidEndDate FROM biddocument WHERE id = ? AND isDeleted = 0`, [bidId])
  if (!b?.bidEndDate) return null
  const end = new Date(b.bidEndDate)
  const lockFrom = end.getTime() - s.daysBefore * 86_400_000
  if (Date.now() < lockFrom) return null
  const isAdmin = await callerIsAdmin(req)
  if (s.adminExempt && isAdmin) return null
  // An Admin can give a user the special permission "Edit locked bids" (Users page): they may then keep working after the lock.
  // Their normal upload / edit / delete permissions still decide what they can do.
  if (!isAdmin && (await userHasPerm(req.headers.get('x-user-id'), 'bid:edit-after-lock'))) return null
  const when = end.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  return NextResponse.json({ error: `Documents of this bid are view-only: uploads and changes stop ${s.daysBefore} day(s) before it ends (${when}).`, locked: true }, { status: 423 })
}

// For routes that only know the document id.
export async function checkDocumentBidLock(req: NextRequest, documentId: string): Promise<NextResponse | null> {
  const [d] = await query<{ bidDocumentId: string | null }>(`SELECT bidDocumentId FROM document WHERE id = ?`, [documentId])
  return checkBidLock(req, d?.bidDocumentId)
}
