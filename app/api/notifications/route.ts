import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

// A notification with userId NULL is for everyone; one with a userId (e.g. a bid-chat tag) is only for that person.
export async function GET(req: NextRequest) {
  try {
    const me = req.headers.get('x-user-id') || ''
    const notifications = await query<Record<string, unknown>>(
      `SELECT * FROM notification WHERE isDeleted = 0 AND (userId IS NULL OR userId = ?) ORDER BY createdOn DESC LIMIT 50`,
      [me]
    )
    return NextResponse.json(notifications)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const me = req.headers.get('x-user-id') || ''
    await query(`UPDATE notification SET isDeleted = 1 WHERE userId IS NULL OR userId = ?`, [me])
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete notifications' }, { status: 500 })
  }
}
