import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { userHasPerm } from '@/lib/access'
import { missingRequiredDocs } from '@/lib/bidChecklist'

// "What needs me today" for the dashboard. Bids = ones assigned to me ("All Users" included); Admins see all.
export async function GET(req: NextRequest) {
  try {
    const meId = req.headers.get('x-user-id') || ''
    const role = req.headers.get('x-user-role') || ''
    const meName = decodeURIComponent(req.headers.get('x-user-name') || '').toLowerCase()
    const [u] = await query<{ username: string }>(`SELECT username FROM user WHERE id = ?`, [meId])
    const mine = [meName, (u?.username || '').toLowerCase(), 'all users'].filter(Boolean)

    const bids = await query<{ id: string; title: string; gemOrderId: string | null; uploadedBy: string | null; bidEndDate: string }>(
      `SELECT id, title, gemOrderId, uploadedBy, bidEndDate FROM biddocument
       WHERE isDeleted = 0 AND isCompleted = 0 AND bidEndDate IS NOT NULL AND bidEndDate >= NOW() AND bidEndDate < DATE_ADD(NOW(), INTERVAL 7 DAY)
         AND (bidStatus IS NULL OR bidStatus <> 'BID_RA_AWARDED') ORDER BY bidEndDate ASC LIMIT 30`)
    const closing = []
    for (const b of bids) {
      const assigned = (b.uploadedBy || '').split(',').map(s => s.trim().toLowerCase())
      if (role !== 'ADMIN' && !assigned.some(a => mine.includes(a))) continue
      const m = await missingRequiredDocs(b.id)
      closing.push({ id: b.id, label: b.gemOrderId || b.title, endsAt: b.bidEndDate, missingDocs: m.missing.length })
    }

    const unreadRows = await query<{ n: number }>(
      `SELECT COUNT(*) AS n FROM bid_message m LEFT JOIN bid_chat_read r ON r.bidId = m.bidId AND r.userId = ?
       WHERE m.isDeleted = 0 AND m.senderId <> ? AND r.lastReadOn IS NULL AND m.mentions LIKE ?`, [meId, meId, `%"id":"${meId}"%`])
    const unreadRows2 = await query<{ n: number }>(
      `SELECT COUNT(*) AS n FROM bid_message m JOIN bid_chat_read r ON r.bidId = m.bidId AND r.userId = ?
       WHERE m.isDeleted = 0 AND m.senderId <> ? AND m.createdOn > r.lastReadOn`, [meId, meId])
    const chatUnread = Number(unreadRows[0]?.n || 0) + Number(unreadRows2[0]?.n || 0)

    let approvals = 0
    if (await userHasPerm(meId, 'approve', 'tab:approvals')) {
      approvals = Number((await query<{ n: number }>(`SELECT COUNT(*) n FROM documentmeta dm JOIN document d ON d.id = dm.documentId WHERE d.isDeleted = 0 AND dm.approvalStatus = 'PENDING'`))[0]?.n || 0)
    }
    return NextResponse.json({ closing, chatUnread, approvals })
  } catch (e) {
    console.error('my-tasks error:', e)
    return NextResponse.json({ closing: [], chatUnread: 0, approvals: 0 })
  }
}
