import { NextResponse } from 'next/server'
import { indiaPostReady } from '@/lib/indiaPost'
import { getBookingConfig, bookingMissingConfig, barcodesLeft } from '@/lib/indiaPostBooking'

// What the Create Shipment form needs: whether booking is set up, the sender defaults, and barcodes left.
export async function GET() {
  try {
    const c = await getBookingConfig()
    const missing = await bookingMissingConfig()
    return NextResponse.json({
      configured: await indiaPostReady(),
      bookingReady: missing.length === 0,
      missing,
      sender: c.sender,
      dropoffOfficeId: c.dropoffOfficeId,
      barcodesLeft: missing.length === 0 ? await barcodesLeft() : null,
    })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load the India Post settings' }, { status: 500 })
  }
}
