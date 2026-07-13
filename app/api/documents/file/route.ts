import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { UPLOADS_DIR } from '@/lib/uploads'

export async function PUT(req: NextRequest) {
  try {
    const { fileName, content } = await req.json()

    if (!fileName || !content) {
      return NextResponse.json({ error: 'fileName and content required' }, { status: 400 })
    }

    // Security: prevent path traversal
    const safe = path.basename(fileName)
    if (!safe.startsWith('generated_') || !safe.endsWith('.html')) {
      return NextResponse.json({ error: 'Invalid file' }, { status: 400 })
    }

    const filePath = path.join(UPLOADS_DIR, safe)
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    fs.writeFileSync(filePath, content, 'utf8')
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('File update error:', error)
    return NextResponse.json({ error: 'Failed to update file' }, { status: 500 })
  }
}
