import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import { requirePerm } from '@/lib/access'
import { query } from '@/lib/db'
import { readUploadedFileBuffer } from '@/lib/uploads'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const denied = await requirePerm(req, 'download', 'view')
    if (denied) return denied
    const { id } = await params
    const rows = await query<Record<string, unknown>>(
      `SELECT filePath, fileName, fileType FROM documentmeta WHERE documentId = ?`,
      [id]
    )
    const docMeta = rows[0]
    if (!docMeta?.filePath) return new NextResponse('No file attached', { status: 404 })

    const file = await readUploadedFileBuffer(path.basename(docMeta.filePath as string))
    if (!file) return new NextResponse('File not found', { status: 404 })

    const fileName = (docMeta.fileName as string) || 'download'
    // Header values must be ASCII -- a name with Hindi/accented characters or quotes would
    // otherwise make NextResponse throw and the whole download 500. RFC 5987 filename*
    // carries the real name; the plain filename is an ASCII fallback.
    const asciiName = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_')

    return new NextResponse(new Uint8Array(file), {
      headers: {
        'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Content-Type': (docMeta.fileType as string) || 'application/octet-stream',
      },
    })
  } catch (error) {
    console.error('GET /api/documents/[id]/download error:', error)
    return new NextResponse('Download failed', { status: 500 })
  }
}
