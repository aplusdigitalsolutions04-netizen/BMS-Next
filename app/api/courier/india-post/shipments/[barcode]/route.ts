import { NextRequest, NextResponse } from 'next/server'
import { getShipment } from '@/lib/indiaPostBooking'
import { requireCourier } from '@/lib/courierApi'

// GET -> one shipment with its stored tracking events and the booked article details
export async function GET(req: NextRequest, { params }: { params: Promise<{ barcode: string }> }) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  try {
    const { barcode } = await params
    const s = await getShipment(barcode)
    if (!s) return NextResponse.json({ error: 'Shipment not found' }, { status: 404 })
    let events: unknown[] = []
    try { events = JSON.parse(s.events || '[]') } catch { /* keep empty */ }
    let article: Record<string, unknown> = {}
    try { article = JSON.parse(s.article || '{}') } catch { /* keep empty */ }
    const { article: _a, response: _r, events: _e, ...rest } = s
    void _a; void _r; void _e
    return NextResponse.json({
      shipment: {
        ...rest, events, found: !!s.found, delivered: !!s.delivered, returned: !!s.returned,
        sender: { name: article.sender_name, city: article.sender_city, pincode: article.sender_pincode },
        receiverAddress: [article.receiver_add_line_1, article.receiver_add_line_2, article.receiver_add_line_3].filter(Boolean).join(', '),
        insuranceValue: article.value_of_insurance || 0, codAmount: article.value_for_codr_cod || 0, ack: article.ack === 'TRUE',
        length: article.length || '', breadth: article.breadth_diameter || '', height: article.height || '',
      },
    })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load the shipment' }, { status: 500 })
  }
}
