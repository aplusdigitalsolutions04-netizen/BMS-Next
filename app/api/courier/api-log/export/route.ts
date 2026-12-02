import { NextRequest, NextResponse } from 'next/server'
import { buildReport } from '@/lib/indiaPostLog'
import { requireCourierAdmin } from '@/lib/courierApi'

// GET ?mode=latest|all&format=txt|json -> the test report as a download (for sending to India Post). Admin only.
export async function GET(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return auth
  try {
    const sp = new URL(req.url).searchParams
    const r = await buildReport(sp.get('mode') === 'all' ? 'all' : 'latest', sp.get('format') === 'json' ? 'json' : 'txt')
    return new NextResponse(r.body, { headers: { 'Content-Type': r.type, 'Content-Disposition': `attachment; filename="${r.filename}"` } })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to build the report' }, { status: 500 })
  }
}
