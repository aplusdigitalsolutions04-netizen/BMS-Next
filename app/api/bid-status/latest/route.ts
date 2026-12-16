import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables } from '@/lib/bidStatus'

// Latest status change per bid (reason, remarks, who and when) for the Bid Status page.
export async function GET() {
  try {
    await ensureBidStatusTables()
    const rows = await query<Record<string, unknown>>(`
      SELECT h.bidId, h.toStatus, h.reasonText, h.remarks, h.changedBy, h.changedOn
      FROM bid_status_history h JOIN (SELECT bidId, MAX(changedOn) mt FROM bid_status_history GROUP BY bidId) x ON x.bidId = h.bidId AND x.mt = h.changedOn`)
    return NextResponse.json(Object.fromEntries(rows.map(r => [r.bidId as string, r])))
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
