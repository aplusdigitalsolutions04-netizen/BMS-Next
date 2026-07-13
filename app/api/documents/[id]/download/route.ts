import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { query } from '@/lib/db'

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads')

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const rows = await query<Record<string, unknown>>(
      `SELECT filePath, fileName, fileType FROM documentmeta WHERE documentId = ?`,
      [id]
    )
    const docMeta = rows[0]
    if (!docMeta?.filePath) return new NextResponse('No file attached', { status: 404 })

    const fullPath = path.resolve(process.cwd(), docMeta.filePath as string)
    if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) {
      return new NextResponse('Forbidden', { status: 403 })
    }
    if (!fs.existsSync(fullPath)) return new NextResponse('File not found', { status: 404 })

    const file = fs.readFileSync(fullPath)
    const fileName = (docMeta.fileName as string) || 'download'

    return new NextResponse(file, {
      headers: {
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Type': (docMeta.fileType as string) || 'application/octet-stream',
      },
    })
  } catch {
    return new NextResponse('Download failed', { status: 500 })
  }
}
