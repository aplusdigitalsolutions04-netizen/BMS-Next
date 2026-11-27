import { NextRequest, NextResponse } from 'next/server'
import { indiaPostReady } from '@/lib/indiaPost'
import { getBookingConfig, bookingMissingConfig, barcodesLeft, type Service } from '@/lib/indiaPostBooking'
import { requireCourier } from '@/lib/courierApi'

// What the Create Shipment form needs: whether booking is set up, the sender defaults, and barcodes left.
export async function GET(req: NextRequest) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  try {
    const c = await getBookingConfig()
    // Speed Post (SPP) and Business Parcel (IPP) each have their own contract id and barcode series.
    const services = {} as Record<Service, { ready: boolean; missing: string[]; barcodesLeft: number | null }>
    for (const s of ['SP', 'BP'] as Service[]) {
      const missing = await bookingMissingConfig(s)
      services[s] = { ready: missing.length === 0, missing, barcodesLeft: missing.length === 0 ? await barcodesLeft(s) : null }
    }
    const anyReady = services.SP.ready || services.BP.ready
    return NextResponse.json({
      configured: await indiaPostReady(),
      bookingReady: anyReady,
      missing: anyReady ? [] : services.SP.missing,
      services,
      sender: c.sender,
      dropoffOfficeId: c.dropoffOfficeId,
    })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load the India Post settings' }, { status: 500 })
  }
}
