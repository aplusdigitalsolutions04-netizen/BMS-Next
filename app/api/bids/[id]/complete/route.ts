import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables, getStatusRows } from '@/lib/bidStatus'
import { actorName } from '@/lib/courierApi'

// POST { complete: boolean } -> marks the bid complete (moves it to the Completed tab) or re-opens it.
// A status that belongs to the other stage is cleared, because the two stages have different statuses.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureBidStatusTables()
    const { id } = await params
    const { complete } = await req.json() as { complete: boolean }
    const bid = (await query<{ bidStatus: string | null; title: string }>('SELECT bidStatus, title FROM biddocument WHERE id = ? AND isDeleted = 0', [id]))[0]
    if (!bid) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    const by = await actorName(req)
    const st = (await getStatusRows()).find(s => s.code === bid.bidStatus)
    const stale = st && st.stage !== 'BOTH' && (st.stage === 'AFTER') !== !!complete
    await query(
      `UPDATE biddocument SET isCompleted = ?, completedOn = ${complete ? 'NOW()' : 'NULL'}, completedBy = ?${stale ? ', bidStatus = NULL' : ''} WHERE id = ?`,
      [complete ? 1 : 0, complete ? by : null, id])
    await query('INSERT INTO bid_status_history (id, bidId, fromStatus, toStatus, changedBy) VALUES (?,?,?,?,?)',
      [crypto.randomUUID(), id, bid.bidStatus, complete ? '__COMPLETED' : '__REOPENED', by])
    return NextResponse.json({ ok: true, isCompleted: !!complete, statusCleared: !!stale })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
