import { NextRequest, NextResponse } from 'next/server'
import { getShipment, fetchLabelPdf } from '@/lib/indiaPostBooking'
import { failure, requireCourier } from '@/lib/courierApi'

// GET -> address label PDF for a booked shipment
export async function GET(req: NextRequest, { params }: { params: Promise<{ barcode: string }> }) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  const { barcode } = await params
  const shipment = await getShipment(barcode)
  if (!shipment) return NextResponse.json({ error: 'Shipment not found' }, { status: 404 })
  try {
    const pdf = await fetchLabelPdf(shipment)
    return new NextResponse(new Uint8Array(pdf), {
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${shipment.barcode}.pdf"` },
    })
  } catch (err) {
    return failure(err, 'label failed')
  }
}
