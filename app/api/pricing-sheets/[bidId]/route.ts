import { requirePerm } from '@/lib/access'
import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureSheetTables } from '@/lib/sheetsDb'
import { actorName } from '@/lib/courierApi'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ bidId: string }> }) {
  try {
    await ensureSheetTables()
    const { bidId } = await params
    const rows = await query<{ defaults: string | null; itemRows: string | null; updatedBy: string | null; updatedOn: string }>('SELECT defaults, itemRows, updatedBy, updatedOn FROM pricing_sheet WHERE bidId = ?', [bidId])
    if (!rows[0]) return NextResponse.json({ saved: false })
    return NextResponse.json({
      saved: true,
      defaults: rows[0].defaults ? JSON.parse(rows[0].defaults) : null,
      rows: rows[0].itemRows ? JSON.parse(rows[0].itemRows) : [],
      updatedBy: rows[0].updatedBy, updatedOn: rows[0].updatedOn,
    })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ bidId: string }> }) {
  try {
    const denied = await requirePerm(req, 'edit')
    if (denied) return denied
    await ensureSheetTables()
    const { bidId } = await params
    const b = await req.json()
    await query(
      'INSERT INTO pricing_sheet (bidId, defaults, itemRows, updatedBy) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE defaults = VALUES(defaults), itemRows = VALUES(itemRows), updatedBy = VALUES(updatedBy)',
      [bidId, JSON.stringify(b.defaults ?? null), JSON.stringify(b.rows ?? []), await actorName(req)]
    )
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// DELETE -> forget the saved sheet so the bid's products are read in again fresh.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ bidId: string }> }) {
  try {
    const denied = await requirePerm(req, 'delete')
    if (denied) return denied
    await ensureSheetTables()
    const { bidId } = await params
    await query('DELETE FROM pricing_sheet WHERE bidId = ?', [bidId])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
