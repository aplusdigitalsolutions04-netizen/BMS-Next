import { NextRequest, NextResponse } from 'next/server'
import { testIndiaPostLogin, explainError } from '@/lib/indiaPost'
import { requireCourierAdmin } from '@/lib/courierApi'

// POST -> tries to log in with the saved details so a wrong password / URL / blocked IP shows up straight away
export async function POST(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return auth
  try {
    await testIndiaPostLogin()
    return NextResponse.json({ ok: true, message: 'Connected. Login worked.' })
  } catch (err) {
    return NextResponse.json({ ok: false, message: explainError(err) })
  }
}
