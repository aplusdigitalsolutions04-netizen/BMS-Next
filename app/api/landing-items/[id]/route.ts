import { requirePerm } from '@/lib/access'
import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureSheetTables, num, txt } from '@/lib/sheetsDb'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'edit')
    if (denied) return denied
    await ensureSheetTables()
    const { id } = await params
    const b = await req.json()
    await query('UPDATE landing_item SET itemMfm=?, model=?, itemCode=?, linksForPrice=?, link=?, landingPrice=?, priceOn=? WHERE id=?',
      [txt(b.itemMfm), txt(b.model), txt(b.itemCode, 120), txt(b.linksForPrice, 5000), txt(b.link, 5000), num(b.landingPrice), num(b.priceOn), id])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'delete')
    if (denied) return denied
    await ensureSheetTables()
    const { id } = await params
    await query('DELETE FROM landing_item WHERE id = ?', [id])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
