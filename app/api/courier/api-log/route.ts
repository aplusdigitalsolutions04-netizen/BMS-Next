import { NextRequest, NextResponse } from 'next/server'
import { listLog, clearLog } from '@/lib/indiaPostLog'
import { requireCourierAdmin } from '@/lib/courierApi'

// GET -> the most recent India Post API calls (without the bodies). Admin only.
export async function GET(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json({ calls: await listLog(Number(new URL(req.url).searchParams.get('limit')) || 40) })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load the API log' }, { status: 500 })
  }
}

// DELETE -> empties the log
export async function DELETE(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json({ removed: await clearLog() })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to clear the API log' }, { status: 500 })
  }
}
