import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'

// PATCH { isPinned } -- pin / unpin a message.  DELETE -- remove a message (its sender or an Admin only).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; mid: string }> }) {
  try {
    const denied = await requirePerm(req, 'tab:bid-docs'); if (denied) return denied
    const { id, mid } = await params
    const meId = req.headers.get('x-user-id') || ''
    if (!meId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    const { isPinned } = await req.json()
    const r = await query<{ id: string }>(`SELECT id FROM bid_message WHERE id = ? AND bidId = ? AND isDeleted = 0`, [mid, id])
    if (!r.length) return NextResponse.json({ error: 'Message not found' }, { status: 404 })
    await query(`UPDATE bid_message SET isPinned = ?, pinnedBy = ? WHERE id = ?`, [isPinned ? 1 : 0, isPinned ? meId : null, mid])
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('PATCH bid message error:', e)
    return NextResponse.json({ error: 'Failed to update the message' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; mid: string }> }) {
  try {
    const { id, mid } = await params
    const meId = req.headers.get('x-user-id') || ''
    const role = req.headers.get('x-user-role') || ''
    const r = await query<{ senderId: string }>(`SELECT senderId FROM bid_message WHERE id = ? AND bidId = ? AND isDeleted = 0`, [mid, id])
    if (!r.length) return NextResponse.json({ error: 'Message not found' }, { status: 404 })
    if (r[0].senderId !== meId && role !== 'ADMIN') return NextResponse.json({ error: 'Only the sender or an Admin can delete a message' }, { status: 403 })
    await query(`UPDATE bid_message SET isDeleted = 1 WHERE id = ?`, [mid])
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('DELETE bid message error:', e)
    return NextResponse.json({ error: 'Failed to delete the message' }, { status: 500 })
  }
}
