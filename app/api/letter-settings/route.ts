import { NextRequest, NextResponse } from 'next/server'
import { getLetterSettings, saveLetterSettings, LETTER_DEFAULTS } from '@/lib/letterSettings'
import { requireCourierAdmin } from '@/lib/courierApi'

export async function GET() {
  try { return NextResponse.json({ settings: await getLetterSettings(), defaults: LETTER_DEFAULTS }) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}

export async function PUT(req: NextRequest) {
  const auth = await requireCourierAdmin(req)
  if (auth instanceof NextResponse) return NextResponse.json({ error: 'Only an Admin can change the letter settings.' }, { status: 403 })
  try { return NextResponse.json({ settings: await saveLetterSettings((await req.json()).settings || {}) }) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
