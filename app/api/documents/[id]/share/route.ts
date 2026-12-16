import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm, userHasPerm } from '@/lib/access'
import { checkBidLock } from '@/lib/uploadLock'

interface Src {
  id: string; firmId: string | null; title: string; documentNumber: string | null; issueDate: string | null; expiryDate: string | null
  bidDocumentId: string | null; shareGroup: string | null
  categoryCode: string | null; departmentCode: string | null; statusCode: string | null; description: string | null; keywords: string | null
  fileName: string | null; fileSize: number | null; fileType: string | null; tags: string | null; filePath: string | null
  uploadedBy: string | null; approvalStatus: string | null
}

async function loadSource(id: string): Promise<Src | null> {
  const [r] = await query<Src>(
    `SELECT d.id, d.firmId, d.title, d.documentNumber, d.issueDate, d.expiryDate, d.bidDocumentId, d.shareGroup,
            dm.categoryCode, dm.departmentCode, dm.statusCode, dm.description, dm.keywords, dm.fileName, dm.fileSize, dm.fileType,
            dm.tags, dm.filePath, dm.uploadedBy, dm.approvalStatus
     FROM document d JOIN documentmeta dm ON dm.documentId = d.id WHERE d.id = ? AND d.isDeleted = 0`, [id])
  return r || null
}

// GET: the bids that currently hold a copy of this document (the document's own bid included).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const src = await loadSource(id)
    if (!src) return NextResponse.json({ error: 'Document not found' }, { status: 404 })
    const rows = src.shareGroup
      ? await query<{ documentId: string; bidId: string }>(`SELECT id AS documentId, bidDocumentId AS bidId FROM document WHERE shareGroup = ? AND isDeleted = 0 AND bidDocumentId IS NOT NULL`, [src.shareGroup])
      : [{ documentId: src.id, bidId: src.bidDocumentId || '' }]
    return NextResponse.json({ bids: rows })
  } catch (e) {
    console.error('GET document share error:', e)
    return NextResponse.json({ error: 'Failed to load' }, { status: 500 })
  }
}

// POST { bidIds }: the full set of bids that should hold this uploaded file (this document's own bid always stays).
// Bids newly in the set get a copy that uses the same stored file (it is not uploaded again); bids taken out of the set
// lose their copy. The file itself is only ever removed from a bid -- other bids keep theirs.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await req.json().catch(() => ({}))
    const wanted: string[] = Array.isArray(body.bidIds) ? Array.from(new Set(body.bidIds.map(String))) : []
    const src = await loadSource(id)
    if (!src) return NextResponse.json({ error: 'Document not found' }, { status: 404 })
    if (!src.bidDocumentId) return NextResponse.json({ error: 'Only documents of a bid can be shared between bids.' }, { status: 400 })
    if (!src.filePath || src.fileName?.startsWith('generated_')) {
      return NextResponse.json({ error: 'Only uploaded files can be shared. Generated documents are specific to one bid.' }, { status: 400 })
    }
    if (!wanted.includes(src.bidDocumentId)) wanted.push(src.bidDocumentId)

    const group = src.shareGroup || crypto.randomUUID()
    const existing = await query<{ id: string; bidDocumentId: string }>(
      `SELECT id, bidDocumentId FROM document WHERE (shareGroup = ? OR id = ?) AND isDeleted = 0 AND bidDocumentId IS NOT NULL`, [group, id])
    const have = new Map(existing.map(r => [r.bidDocumentId, r.id]))
    const toAdd = wanted.filter(b => !have.has(b))
    const toRemove = existing.filter(r => !wanted.includes(r.bidDocumentId))

    if (toAdd.length && (await requirePerm(req, 'upload'))) return NextResponse.json({ error: 'You do not have the "upload" permission for this.' }, { status: 403 })
    if (toRemove.length && !(await userHasPerm(req.headers.get('x-user-id'), 'delete'))) return NextResponse.json({ error: 'You do not have the "delete" permission for this.' }, { status: 403 })

    const bids = wanted.length
      ? await query<{ id: string; firmId: string | null; title: string; gemOrderId: string | null }>(`SELECT id, firmId, title, gemOrderId FROM biddocument WHERE isDeleted = 0 AND id IN (${[...new Set([...wanted, ...toRemove.map(r => r.bidDocumentId)])].map(() => '?').join(',')})`, [...new Set([...wanted, ...toRemove.map(r => r.bidDocumentId)])])
      : []
    const bidName = new Map(bids.map(b => [b.id, b.gemOrderId || b.title]))
    for (const b of toAdd) if (!bidName.has(b)) return NextResponse.json({ error: 'One of the bids was not found.' }, { status: 404 })
    for (const b of [...toAdd, ...toRemove.map(r => r.bidDocumentId)]) {
      const locked = await checkBidLock(req, b)   // a bid that no longer exists is never locked
      if (locked) return NextResponse.json({ error: `${bidName.get(b) || 'A bid'}: documents are view-only now (too close to the bid end date).`, locked: true }, { status: 423 })
    }

    if (!src.shareGroup) await query(`UPDATE document SET shareGroup = ? WHERE id = ?`, [group, id])
    for (const bidId of toAdd) {
      const docId = crypto.randomUUID()
      const firmId = bids.find(b => b.id === bidId)?.firmId || src.firmId
      await query(
        `INSERT INTO document (id, firmId, title, documentNumber, issueDate, expiryDate, isArchived, isDeleted, bidDocumentId, createdOn, shareGroup) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, NOW(), ?)`,
        [docId, firmId, src.title, `BID-${Date.now()}-${Math.floor(Math.random() * 1000)}`, src.issueDate, src.expiryDate, bidId, group])
      await query(
        `INSERT INTO documentmeta (id, documentId, categoryCode, departmentCode, statusCode, description, keywords, fileName, fileSize, fileType, tags, filePath, uploadedBy, uploadDate, version, approvalStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), 1, ?)`,
        [crypto.randomUUID(), docId, src.categoryCode, src.departmentCode, src.statusCode, src.description, src.keywords, src.fileName, src.fileSize, src.fileType, src.tags, src.filePath, src.uploadedBy || 'system', src.approvalStatus || 'PENDING'])
    }
    for (const r of toRemove) await query(`UPDATE document SET isDeleted = 1 WHERE id = ?`, [r.id])
    return NextResponse.json({ added: toAdd.length, removed: toRemove.length })
  } catch (e) {
    console.error('POST document share error:', e)
    return NextResponse.json({ error: 'Failed to share the document' }, { status: 500 })
  }
}
