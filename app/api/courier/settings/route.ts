import { NextRequest, NextResponse } from 'next/server'
import { getCourierFormValues, saveCourierValues, missingRequired } from '@/lib/courierSettings'
import { actorName, isAdmin, forbidden } from '@/lib/courierApi'

// GET -> field values for the settings form (the password is never sent back, only whether one is saved) + what is still missing
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return forbidden()
  try {
    return NextResponse.json({ values: await getCourierFormValues(), missing: await missingRequired() })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load the courier settings' }, { status: 500 })
  }
}

// PUT { values: { key: value } } -> save. A blank password keeps the saved one. Admin only: these are account logins.
export async function PUT(req: NextRequest) {
  if (!(await isAdmin(req))) return forbidden()
  try {
    const body = await req.json()
    await saveCourierValues(body?.values || {}, await actorName(req))
    return NextResponse.json({ message: 'Saved', missing: await missingRequired() })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to save' }, { status: 400 })
  }
}
