import { NextResponse } from 'next/server'

// Document approval was removed from the app, so there is nothing left to remind about or auto-remove.
// Kept as a harmless endpoint so a cron job that still calls it does not fail.
export async function GET() {
  return NextResponse.json({ success: true, disabled: true, message: 'Document approval is no longer used.' })
}
export const POST = GET
