import { NextResponse } from 'next/server'
import { query } from '@/lib/db'

// Every Terms & Conditions letter generated from a bid, newest first.
export async function GET() {
  try {
    const rows = await query(
      `SELECT d.id, d.title, d.documentNumber, d.bidDocumentId, d.createdOn, dm.fileName, dm.filePath, dm.fileSize, dm.uploadedBy,
              f.name AS firmName, b.gemOrderId
         FROM document d
         JOIN documentmeta dm ON dm.documentId = d.id
         LEFT JOIN firm f ON f.id = d.firmId
         LEFT JOIN biddocument b ON b.id = d.bidDocumentId
        WHERE d.isDeleted = 0 AND dm.fileName LIKE 'generated\\_%'
        ORDER BY d.createdOn DESC LIMIT 500`)
    return NextResponse.json(rows)
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
