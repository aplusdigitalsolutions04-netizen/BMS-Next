import { NextRequest, NextResponse } from 'next/server'
import { syncTracking } from '@/lib/indiaPostSync'
import { failure, requireCourier } from '@/lib/courierApi'

// POST { barcodes?: string[] } -> asks India Post for fresh events (the given barcodes, or every shipment not yet
// delivered / returned) and saves them.
export async function POST(req: NextRequest) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  try {
    const body = await req.json().catch(() => ({}))
    const barcodes = Array.isArray(body?.barcodes) ? body.barcodes.map(String) : undefined
    const result = await syncTracking(barcodes)
    return NextResponse.json({ result })
  } catch (err) {
    return failure(err, 'tracking refresh failed')
  }
}
