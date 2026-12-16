import { requirePerm } from '@/lib/access'
import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureSheetTables, num, txt } from '@/lib/sheetsDb'

type Row = Record<string, unknown>
const cols = (b: Row) => [txt(b.itemMfm), txt(b.model), txt(b.itemCode, 120), txt(b.linksForPrice, 5000), txt(b.link, 5000), num(b.landingPrice), num(b.priceOn)]

export async function GET() {
  try {
    await ensureSheetTables()
    return NextResponse.json(await query('SELECT * FROM landing_item ORDER BY createdOn DESC, id LIMIT 20000'))
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// POST one row, or { rows: [...] } for an import. An imported row with the same ID (or same MFM + model) as an
// existing one updates it instead of creating a duplicate.
export async function POST(req: NextRequest) {
  try {
    const denied = await requirePerm(req, 'create', 'upload')
    if (denied) return denied
    await ensureSheetTables()
    const body = await req.json()
    const list: Row[] = Array.isArray(body.rows) ? body.rows : [body]
    let added = 0, updated = 0
    for (const r of list) {
      const [mfm, model, code, links, link, landing, priceOn] = cols(r)
      if (!mfm && !model && !code) continue
      let existing: Row | undefined
      if (Array.isArray(body.rows)) {
        const found = code
          ? await query<Row>('SELECT id FROM landing_item WHERE itemCode = ? LIMIT 1', [code])
          : await query<Row>('SELECT id FROM landing_item WHERE itemMfm <=> ? AND model <=> ? LIMIT 1', [mfm, model])
        existing = found[0]
      }
      if (existing) {
        await query('UPDATE landing_item SET itemMfm=?, model=?, itemCode=?, linksForPrice=?, link=?, landingPrice=?, priceOn=? WHERE id=?', [mfm, model, code, links, link, landing, priceOn, existing.id])
        updated++
      } else {
        await query('INSERT INTO landing_item (id, itemMfm, model, itemCode, linksForPrice, link, landingPrice, priceOn) VALUES (?,?,?,?,?,?,?,?)', [crypto.randomUUID(), mfm, model, code, links, link, landing, priceOn])
        added++
      }
    }
    return NextResponse.json({ added, updated })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
