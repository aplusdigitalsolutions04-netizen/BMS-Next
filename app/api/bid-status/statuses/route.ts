import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables, getStatusRows } from '@/lib/bidStatus'

// POST { value, stage, needsReason } -> a new status. It shows up in the Bid Status dropdowns straight away.
export async function POST(req: NextRequest) {
  try {
    await ensureBidStatusTables()
    const b = await req.json()
    const value = String(b.value || '').trim().slice(0, 100)
    if (!value) return NextResponse.json({ error: 'Status name is required' }, { status: 400 })
    const rows = await getStatusRows()
    if (rows.some(r => r.value.toLowerCase() === value.toLowerCase())) return NextResponse.json({ error: 'This status already exists' }, { status: 409 })
    const code = `ST_${value.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30)}_${Date.now().toString(36).toUpperCase()}`
    const [{ m }] = await query<{ m: number | null }>("SELECT MAX(sortOrder) AS m FROM masterdata WHERE groupCode = 'BID_STATUS'")
    await query("INSERT INTO masterdata (code, groupCode, value, sortOrder, isDeleted) VALUES (?, 'BID_STATUS', ?, ?, 0)", [code, value, (m || 0) + 1])
    const stage = ['BEFORE', 'AFTER', 'BOTH'].includes(b.stage) ? b.stage : 'AFTER'
    await query('INSERT INTO bid_status_setting (code, needsReason, stage) VALUES (?,?,?)', [code, b.needsReason ? 1 : 0, stage])
    return NextResponse.json({ statuses: await getStatusRows() })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
