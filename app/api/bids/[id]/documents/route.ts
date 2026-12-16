import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const rows = await query<Record<string, unknown>>(`
      SELECT d.id, d.title, d.firmId, d.createdOn, d.shareGroup,
        CASE WHEN d.shareGroup IS NULL THEN 1 ELSE (SELECT COUNT(*) FROM document x WHERE x.shareGroup = d.shareGroup AND x.isDeleted = 0) END AS sharedCount,
        dm.fileName, dm.fileSize, dm.fileType, dm.filePath, dm.uploadedBy, dm.uploadDate,
        dm.approvalStatus,
        CASE WHEN dm.filePath IS NULL THEN NULL
             ELSE (SELECT COUNT(*) FROM drive_files df WHERE df.filename = SUBSTRING_INDEX(dm.filePath, '/', -1)) END AS onDrive,
        f.name AS firmName
      FROM document d
      LEFT JOIN documentmeta dm ON dm.documentId = d.id
      LEFT JOIN firm f ON f.id = d.firmId
      WHERE d.bidDocumentId = ? AND d.isDeleted = 0
      ORDER BY d.createdOn DESC
    `, [id])
    return NextResponse.json(rows.map(r => ({ ...r, sharedCount: Number(r.sharedCount) || 1, onDrive: r.onDrive === null ? null : Number(r.onDrive) > 0 })))
  } catch (error) {
    console.error('GET bid documents error:', error)
    return NextResponse.json({ error: 'Failed to fetch bid documents' }, { status: 500 })
  }
}
