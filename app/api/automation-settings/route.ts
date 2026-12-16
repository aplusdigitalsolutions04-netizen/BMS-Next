import { NextRequest, NextResponse } from 'next/server'
import { getAutomation, saveAutomation } from '@/lib/automationSettings'
import { requireAdminOnly } from '@/lib/access'

// GET: any signed-in user (the bid screens need the upload-lock rule). PUT: Admin only.
export async function GET() {
  return NextResponse.json(await getAutomation())
}
export async function PUT(req: NextRequest) {
  const denied = await requireAdminOnly(req); if (denied) return denied
  try { return NextResponse.json(await saveAutomation(await req.json())) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }) }
}
