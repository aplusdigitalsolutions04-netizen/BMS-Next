import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function PATCH(req: NextRequest) {
  try {
    // Someone else's private notification (a bid-chat tag) must not be marked read by this user.
    await query(`UPDATE notification SET isRead = 1 WHERE isRead = 0 AND (userId IS NULL OR userId = ?)`, [req.headers.get('x-user-id') || ''])
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to mark all as read' }, { status: 500 })
  }
}
