import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'
import { saveUploadedFile } from '@/lib/uploads'
import { getUploadSettings } from '@/lib/appSettings'

// GET: the common documents (kept once, copied into bids on demand).
export async function GET(req: NextRequest) {
  try {
    const denied = await requirePerm(req, 'tab:bid-docs'); if (denied) return denied
    const rows = await query<Record<string, unknown>>(
      `SELECT c.id, c.title, c.fileName, c.filePath, c.fileSize, c.fileType, c.uploadedBy, c.createdOn,
        CASE WHEN c.filePath IS NULL THEN NULL
             ELSE (SELECT COUNT(*) FROM drive_files df WHERE df.filename = SUBSTRING_INDEX(c.filePath, '/', -1) COLLATE utf8mb4_unicode_ci) END AS onDrive
       FROM common_document c WHERE c.isDeleted = 0 ORDER BY c.createdOn DESC`)
    return NextResponse.json(rows.map(r => ({ ...r, onDrive: r.onDrive === null ? null : Number(r.onDrive) > 0 })))
  } catch (e) {
    console.error('GET common documents error:', e)
    return NextResponse.json({ error: 'Failed to load common documents' }, { status: 500 })
  }
}

// POST (multipart): title + file. One document per call.
export async function POST(req: NextRequest) {
  try {
    const denied = await requirePerm(req, 'upload'); if (denied) return denied
    const form = await req.formData()
    const file = form.get('file') as File | null
    const title = String(form.get('title') || '').trim()
    const uploadedBy = String(form.get('uploadedBy') || '') || decodeURIComponent(req.headers.get('x-user-name') || '') || 'system'
    if (!file || file.size === 0) return NextResponse.json({ error: 'Choose a file.' }, { status: 400 })
    if (!title) return NextResponse.json({ error: 'title is required.' }, { status: 400 })
    const { maxFileMb } = await getUploadSettings()
    if (file.size > maxFileMb * 1024 * 1024) return NextResponse.json({ error: `"${file.name}" is larger than the ${maxFileMb} MB upload limit set in Settings.` }, { status: 413 })
    const saved = await saveUploadedFile(file, 'common', { folder: 'commonDoc' })
    const id = crypto.randomUUID()
    await query(`INSERT INTO common_document (id, title, fileName, filePath, fileSize, fileType, uploadedBy) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, title, saved.fileName, saved.filePath, saved.fileSize, saved.fileType, uploadedBy])
    return NextResponse.json({ id, title, fileName: saved.fileName, filePath: saved.filePath, fileSize: saved.fileSize, fileType: saved.fileType, uploadedBy, onDrive: saved.onDrive,
      driveWarning: saved.onDrive ? null : (saved.driveError || 'Not saved to Google Drive.') }, { status: 201 })
  } catch (e) {
    console.error('POST common document error:', e)
    return NextResponse.json({ error: 'Failed to upload the common document' }, { status: 500 })
  }
}
