import { NextRequest, NextResponse } from 'next/server'
import { zipSync, strToU8 } from 'fflate'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'
import { readUploadedFileBuffer } from '@/lib/uploads'
import { missingRequiredDocs } from '@/lib/bidChecklist'

const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'file'

// GET: every document of this bid in one ZIP (numbered, readable names) plus a CHECKLIST.txt that says what is still
// missing. Files that cannot be read are listed in the checklist instead of failing the whole download.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'download'); if (denied) return denied
    const { id } = await params
    const [bid] = await query<{ title: string; gemOrderId: string | null }>(`SELECT title, gemOrderId FROM biddocument WHERE id = ? AND isDeleted = 0`, [id])
    if (!bid) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })

    const docs = await query<{ title: string; fileName: string | null; filePath: string | null }>(
      `SELECT d.title, dm.fileName, dm.filePath FROM document d LEFT JOIN documentmeta dm ON dm.documentId = d.id
       WHERE d.bidDocumentId = ? AND d.isDeleted = 0 AND (dm.approvalStatus IS NULL OR dm.approvalStatus <> 'REJECTED') ORDER BY d.createdOn`, [id])

    const files: Record<string, Uint8Array> = {}
    const problems: string[] = []
    let i = 0
    for (const d of docs) {
      const stored = d.filePath ? d.filePath.split('/').pop() : d.fileName
      const buf = await readUploadedFileBuffer(stored)
      if (!buf) { problems.push(`${d.title}: file could not be found`); continue }
      i++
      const ext = (d.fileName || stored || '').match(/\.[A-Za-z0-9]+$/)?.[0] || ''
      files[`${String(i).padStart(2, '0')} - ${clean(d.title)}${ext}`] = new Uint8Array(buf)
    }

    const { required, missing } = await missingRequiredDocs(id)
    const lines = [
      `Bid: ${bid.gemOrderId || bid.title}`, bid.title, `Prepared: ${new Date().toLocaleString('en-IN')}`, '',
      `Files in this package: ${i}`,
      required ? `Compulsory documents: ${required - missing.length} of ${required} uploaded` : 'Compulsory documents: none listed for this bid',
      ...(missing.length ? ['', 'STILL MISSING:', ...missing.map(m => `  - ${m}`)] : []),
      ...(problems.length ? ['', 'COULD NOT ADD:', ...problems.map(m => `  - ${m}`)] : []),
    ]
    files['00 - CHECKLIST.txt'] = strToU8(lines.join('\n'))

    const zip = zipSync(files, { level: 6 })
    const name = clean(bid.gemOrderId || bid.title).replace(/\s/g, '_')
    return new NextResponse(Buffer.from(zip), { headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${name}_submission_package.zip"`,
      'X-Missing-Count': String(missing.length),
    } })
  } catch (e) {
    console.error('Package error:', e)
    return NextResponse.json({ error: 'Could not build the package' }, { status: 500 })
  }
}
