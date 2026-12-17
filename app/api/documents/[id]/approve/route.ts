import { NextResponse } from 'next/server'

// Document approval was removed from the app: documents no longer wait for anyone's approval.
export async function PATCH() {
  return NextResponse.json({ error: 'Document approval is no longer used.' }, { status: 410 })
}
