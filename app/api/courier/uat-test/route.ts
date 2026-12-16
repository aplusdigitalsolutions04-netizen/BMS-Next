import { NextRequest, NextResponse } from 'next/server'
import { runUatTests } from '@/lib/indiaPostUatTest'
import { requireCourierAdmin } from '@/lib/courierApi'

// POST -> calls every India Post API once with sample data (UAT server only) so the answers are in the API log.
export async function POST(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json({ steps: await runUatTests(auth.userName || 'UAT test') })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'The UAT test could not run' }, { status: 500 })
  }
}
