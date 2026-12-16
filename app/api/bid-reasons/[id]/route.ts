import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables } from '@/lib/bidStatus'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureBidStatusTables()
    const { id } = await params
    const b = await req.json()
    const reason = String(b.reason || '').trim()
    if (!reason) return NextResponse.json({ error: 'Reason is required' }, { status: 400 })
    const dup = await query('SELECT id FROM bid_reason WHERE LOWER(reason) = ? AND id <> ? LIMIT 1', [reason.toLowerCase(), id])
    if (dup.length) return NextResponse.json({ error: 'This reason already exists' }, { status: 409 })
    await query('UPDATE bid_reason SET reason = ?, statusCodes = ?, isActive = ? WHERE id = ?', [reason.slice(0, 255), JSON.stringify(b.statusCodes || []), b.isActive === false ? 0 : 1, id])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// History keeps the reason's text, so deleting a reason never changes past records.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureBidStatusTables()
    const { id } = await params
    await query('DELETE FROM bid_reason WHERE id = ?', [id])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
