import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'
import { checkBidLock } from '@/lib/uploadLock'

// POST { bidId }: move this document from its bid to another bid (the same file, nothing is uploaded again).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'edit'); if (denied) return denied
    const { id } = await params
    const { bidId } = await req.json().catch(() => ({ bidId: '' }))
    const [doc] = await query<{ bidDocumentId: string | null; shareGroup: string | null; title: string }>(`SELECT bidDocumentId, shareGroup, title FROM document WHERE id = ? AND isDeleted = 0`, [id])
    if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 })
    if (!doc.bidDocumentId) return NextResponse.json({ error: 'Only documents of a bid can be moved to another bid.' }, { status: 400 })
    if (!bidId || bidId === doc.bidDocumentId) return NextResponse.json({ error: 'Choose a different bid.' }, { status: 400 })
    const [target] = await query<{ id: string; firmId: string | null }>(`SELECT id, firmId FROM biddocument WHERE id = ? AND isDeleted = 0`, [bidId])
    if (!target) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    for (const b of [doc.bidDocumentId, bidId]) { const locked = await checkBidLock(req, b); if (locked) return locked }
    if (doc.shareGroup) {
      const dup = await query<{ id: string }>(`SELECT id FROM document WHERE shareGroup = ? AND bidDocumentId = ? AND isDeleted = 0`, [doc.shareGroup, bidId])
      if (dup.length) return NextResponse.json({ error: 'That bid already has this document.' }, { status: 409 })
    }
    await query(`UPDATE document SET bidDocumentId = ?, firmId = COALESCE(?, firmId) WHERE id = ?`, [bidId, target.firmId, id])
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('POST document move error:', e)
    return NextResponse.json({ error: 'Failed to move the document' }, { status: 500 })
  }
}
