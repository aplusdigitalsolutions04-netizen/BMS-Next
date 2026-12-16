import { NextRequest, NextResponse } from 'next/server'
import { createShipment, listShipments } from '@/lib/indiaPostBooking'
import { actorName, failure } from '@/lib/courierApi'

// GET ?search=&status= -> shipments, newest first
export async function GET(req: NextRequest) {
  try {
    const sp = new URL(req.url).searchParams
    const shipments = await listShipments({ search: sp.get('search') || undefined, status: sp.get('status') || undefined })
    return NextResponse.json({ shipments })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Failed to load shipments' }, { status: 500 })
  }
}

// POST { ...form } -> books the shipment with India Post and stores it with its barcode
export async function POST(req: NextRequest) {
  try {
    const input = await req.json()
    const result = await createShipment({ actor: await actorName(req), input })
    return NextResponse.json({ shipment: result }, { status: 201 })
  } catch (err) {
    return failure(err, 'create shipment failed')
  }
}
