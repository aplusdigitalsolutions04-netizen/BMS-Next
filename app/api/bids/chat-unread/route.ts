import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

// { counts: { <bidId>: n } } : messages from other people that this user has not seen yet. For a bid whose chat
// the user never opened, only messages that tag them count (so old chats do not show a pile of "unread").
export async function GET(req: NextRequest) {
  try {
    const me = req.headers.get('x-user-id')
    if (!me) return NextResponse.json({ counts: {} })
    const rows = await query<{ bidId: string; n: number }>(
      `SELECT m.bidId, COUNT(*) AS n
       FROM bid_message m
       LEFT JOIN bid_chat_read r ON r.bidId = m.bidId AND r.userId = ?
       WHERE m.isDeleted = 0 AND m.senderId <> ?
         AND ((r.lastReadOn IS NOT NULL AND m.createdOn > r.lastReadOn) OR (r.lastReadOn IS NULL AND m.mentions LIKE ?))
       GROUP BY m.bidId`,
      [me, me, `%"id":"${me}"%`]
    )
    const counts: Record<string, number> = {}
    for (const r of rows) counts[r.bidId] = Number(r.n)
    return NextResponse.json({ counts })
  } catch (e) {
    console.error('chat-unread error:', e)
    return NextResponse.json({ counts: {} })
  }
}
