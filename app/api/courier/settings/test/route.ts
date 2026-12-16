import { NextRequest, NextResponse } from 'next/server'
import { testIndiaPostLogin, explainError } from '@/lib/indiaPost'
import { isAdmin, forbidden } from '@/lib/courierApi'

// POST -> tries to log in with the saved details so a wrong password / URL / blocked IP shows up straight away
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return forbidden()
  try {
    await testIndiaPostLogin()
    return NextResponse.json({ ok: true, message: 'Connected. Login worked.' })
  } catch (err) {
    return NextResponse.json({ ok: false, message: explainError(err) })
  }
}
