import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'
import { checkBidLock } from '@/lib/uploadLock'
import { saveBufferAsUpload, readUploadedFileBuffer, getBidFolderName } from '@/lib/uploads'
import path from 'path'

// POST { ids: [commonDocumentId] }: put a COPY of each chosen common document into this bid. The copy is its own file
// (saved under this bid's own Drive folder) and its own document row, so deleting or changing it never affects the
// common document or other bids. A common document whose title the bid already has is skipped.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'upload'); if (denied) return denied
    const { id: bidId } = await params
    const body = await req.json().catch(() => ({}))
    const ids: string[] = Array.isArray(body.ids) ? Array.from(new Set(body.ids.map(String))) : []
    if (!ids.length) return NextResponse.json({ error: 'Choose at least one common document.' }, { status: 400 })
    const locked = await checkBidLock(req, bidId); if (locked) return locked

    const [bid] = await query<{ id: string; firmId: string | null }>(`SELECT id, firmId FROM biddocument WHERE id = ? AND isDeleted = 0`, [bidId])
    if (!bid) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    const bidName = await getBidFolderName(bidId)
    const uploadedBy = decodeURIComponent(req.headers.get('x-user-name') || '') || 'system'

    const commons = await query<{ id: string; title: string; fileName: string; filePath: string; fileSize: number | null; fileType: string | null }>(
      `SELECT id, title, fileName, filePath, fileSize, fileType FROM common_document WHERE isDeleted = 0 AND id IN (${ids.map(() => '?').join(',')})`, ids)
    const have = new Set((await query<{ title: string }>(`SELECT title FROM document WHERE bidDocumentId = ? AND isDeleted = 0`, [bidId])).map(r => r.title.trim().toLowerCase()))

    const added: string[] = [], skipped: string[] = [], failed: string[] = []
    let notOnDrive = 0
    for (const c of commons) {
      if (have.has(c.title.trim().toLowerCase())) { skipped.push(c.title); continue }
      try {
        const buffer = await readUploadedFileBuffer(c.filePath)
        if (!buffer) { failed.push(c.title); continue }
        const ext = path.extname(c.fileName || '') || ''
        const saveName = `file-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
        const stored = await saveBufferAsUpload(buffer, saveName, c.fileType || undefined, 'bidDoc', null, bidName)
        if (!stored.onDrive) notOnDrive++
        const docId = crypto.randomUUID()
        await query(
          `INSERT INTO document (id, firmId, title, documentNumber, issueDate, expiryDate, isArchived, isDeleted, bidDocumentId, createdOn) VALUES (?, ?, ?, ?, NULL, NULL, 0, 0, ?, NOW())`,
          [docId, bid.firmId, c.title, `BID-${Date.now()}-${added.length}`, bidId])
        await query(
          `INSERT INTO documentmeta (id, documentId, fileName, fileSize, fileType, filePath, uploadedBy, uploadDate, version, approvalStatus) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), 1, 'APPROVED')`,
          [crypto.randomUUID(), docId, c.fileName, buffer.length, c.fileType, `/uploads/${saveName}`, uploadedBy])
        added.push(c.title)
        have.add(c.title.trim().toLowerCase())
      } catch (err) {
        console.error('Copy common document failed:', err)
        failed.push(c.title)
      }
    }
    return NextResponse.json({ added, skipped, failed, notOnDrive })
  } catch (e) {
    console.error('POST bid common documents error:', e)
    return NextResponse.json({ error: 'Failed to add the common documents' }, { status: 500 })
  }
}
