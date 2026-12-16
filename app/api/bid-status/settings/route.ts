import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables, getStatusRows } from '@/lib/bidStatus'
import { requireCourierAdmin } from '@/lib/courierApi'

export async function GET() {
  try { return NextResponse.json({ statuses: await getStatusRows() }) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// PUT { settings: [{ code, needsReason, isComplete }] } - Admin only
export async function PUT(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return NextResponse.json({ error: 'Only an Admin can change status settings.' }, { status: 403 })
  try {
    await ensureBidStatusTables()
    const { settings } = await req.json() as { settings: { code: string; needsReason: boolean; stage: string }[] }
    for (const s of settings || []) {
      const stage = ['BEFORE', 'AFTER', 'BOTH'].includes(s.stage) ? s.stage : 'AFTER'
      await query('INSERT INTO bid_status_setting (code, needsReason, stage) VALUES (?,?,?) ON DUPLICATE KEY UPDATE needsReason = VALUES(needsReason), stage = VALUES(stage)', [s.code, s.needsReason ? 1 : 0, stage])
    }
    return NextResponse.json({ statuses: await getStatusRows() })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
