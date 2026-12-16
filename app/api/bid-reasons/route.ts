import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { ensureBidStatusTables } from '@/lib/bidStatus'

const parse = (r: Record<string, unknown>) => ({ id: r.id, reason: r.reason, isActive: !!r.isActive, statusCodes: (() => { try { return JSON.parse(String(r.statusCodes || '[]')) } catch { return [] } })() })

export async function GET() {
  try {
    await ensureBidStatusTables()
    return NextResponse.json((await query<Record<string, unknown>>('SELECT * FROM bid_reason ORDER BY reason')).map(parse))
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  try {
    await ensureBidStatusTables()
    const b = await req.json()
    const reason = String(b.reason || '').trim()
    if (!reason) return NextResponse.json({ error: 'Reason is required' }, { status: 400 })
    const dup = await query('SELECT id FROM bid_reason WHERE LOWER(reason) = ? LIMIT 1', [reason.toLowerCase()])
    if (dup.length) return NextResponse.json({ error: 'This reason already exists' }, { status: 409 })
    await query('INSERT INTO bid_reason (id, reason, statusCodes, isActive) VALUES (?,?,?,1)', [crypto.randomUUID(), reason.slice(0, 255), JSON.stringify(b.statusCodes || [])])
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
