import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables, getStatusRows } from '@/lib/bidStatus'

// PUT { value } -> rename
export async function PUT(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    await ensureBidStatusTables()
    const { code } = await params
    const value = String((await req.json()).value || '').trim().slice(0, 100)
    if (!value) return NextResponse.json({ error: 'Status name is required' }, { status: 400 })
    const rows = await getStatusRows()
    if (rows.some(r => r.code !== code && r.value.toLowerCase() === value.toLowerCase())) return NextResponse.json({ error: 'This status already exists' }, { status: 409 })
    await query("UPDATE masterdata SET value = ? WHERE code = ? AND groupCode = 'BID_STATUS'", [value, code])
    return NextResponse.json({ statuses: await getStatusRows() })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// DELETE -> only for a status no bid uses (otherwise those bids would lose their status name)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    await ensureBidStatusTables()
    const { code } = await params
    const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM biddocument WHERE bidStatus = ? AND isDeleted = 0', [code])
    if (n > 0) return NextResponse.json({ error: `${n} bid(s) use this status, so it cannot be deleted. Change those bids first.` }, { status: 409 })
    await query("UPDATE masterdata SET isDeleted = 1 WHERE code = ? AND groupCode = 'BID_STATUS'", [code])
    return NextResponse.json({ statuses: await getStatusRows() })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
