import { NextRequest, NextResponse } from 'next/server'
import { searchOffices } from '@/lib/indiaPost'
import { failure, requireCourier } from '@/lib/courierApi'

// GET ?pincode=570001 -> post offices that can be used as the drop-off office (also gives city / state for a pincode)
export async function GET(req: NextRequest) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  const pincode = String(new URL(req.url).searchParams.get('pincode') || '').trim()
  if (!/^\d{6}$/.test(pincode)) return NextResponse.json({ error: 'Pincode must be 6 digits' }, { status: 400 })
  try {
    return NextResponse.json({ offices: await searchOffices(pincode) })
  } catch (err) {
    return failure(err, 'pincode lookup failed')
  }
}
