import { NextRequest, NextResponse } from 'next/server'
import { getUploadSettings, setSetting, MAX_UPLOAD_MB_LIMIT } from '@/lib/appSettings'
import { requireCourierAdmin } from '@/lib/courierApi'

// GET -> portal-wide upload limits (every signed-in user needs them for the upload screens).
export async function GET() {
  try { return NextResponse.json(await getUploadSettings()) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

// PUT -> Admin only.
export async function PUT(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return NextResponse.json({ error: 'Only an Admin can change these settings.' }, { status: 403 })
  try {
    const b = await req.json()
    const mb = Number(b.maxFileMb), n = Number(b.maxFilesPerUpload)
    if (!(mb >= 1 && mb <= MAX_UPLOAD_MB_LIMIT)) return NextResponse.json({ error: `File size must be between 1 and ${MAX_UPLOAD_MB_LIMIT} MB.` }, { status: 400 })
    if (!(n >= 1 && n <= 100)) return NextResponse.json({ error: 'Files per upload must be between 1 and 100.' }, { status: 400 })
    await setSetting('maxFileMb', String(Math.floor(mb)))
    await setSetting('maxFilesPerUpload', String(Math.floor(n)))
    return NextResponse.json(await getUploadSettings())
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
