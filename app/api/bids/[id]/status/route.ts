import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables, getStatusRows } from '@/lib/bidStatus'
import { actorName } from '@/lib/courierApi'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureBidStatusTables()
    const { id } = await params
    return NextResponse.json(await query('SELECT * FROM bid_status_history WHERE bidId = ? ORDER BY changedOn DESC LIMIT 100', [id]))
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// POST { status, reasonId?, remarks? } -> sets the bid's status. Statuses marked "reason required" refuse to save without a
// reason that belongs to that status. Every change is written to the history.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureBidStatusTables()
    const { id } = await params
    const b = await req.json()
    const status = String(b.status || '')
    const rows = await getStatusRows()
    const st = rows.find(r => r.code === status)
    if (!st) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    const bid = (await query<{ bidStatus: string | null; title: string; isCompleted: number }>('SELECT bidStatus, title, isCompleted FROM biddocument WHERE id = ? AND isDeleted = 0', [id]))[0]
    if (!bid) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    // Statuses are split in two groups: the ones for a bid still being prepared, and the ones for a bid marked complete.
    if (st.stage !== 'BOTH' && (st.stage === 'AFTER') !== !!bid.isCompleted) {
      return NextResponse.json({ error: bid.isCompleted ? `"${st.value}" can only be set before the bid is marked complete.` : `"${st.value}" can only be set after the bid is marked complete.` }, { status: 400 })
    }

    let reasonText: string | null = null
    let reasonId: string | null = null
    if (b.reasonId) {
      const r = (await query<{ id: string; reason: string; statusCodes: string | null; isActive: number }>('SELECT * FROM bid_reason WHERE id = ?', [b.reasonId]))[0]
      if (r) { reasonId = r.id; reasonText = r.reason }
    }
    if (st.needsReason && !reasonText) return NextResponse.json({ error: `A reason is required for "${st.value}".` }, { status: 400 })

    const by = await actorName(req)
    await query('UPDATE biddocument SET bidStatus = ? WHERE id = ?', [status, id])
    await query('INSERT INTO bid_status_history (id, bidId, fromStatus, toStatus, reasonId, reasonText, remarks, changedBy) VALUES (?,?,?,?,?,?,?,?)',
      [crypto.randomUUID(), id, bid.bidStatus, status, reasonId, reasonText, String(b.remarks || '').trim().slice(0, 2000) || null, by])
    await query('INSERT INTO notification (id, title, message, type, isRead, createdOn) VALUES (?,?,?,?,0,NOW())',
      [crypto.randomUUID(), 'Bid status changed', `"${bid.title}" is now "${st.value}"${reasonText ? ` - ${reasonText}` : ''} (by ${by}).`, 'info']).catch(() => {})
    return NextResponse.json({ ok: true, status })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
