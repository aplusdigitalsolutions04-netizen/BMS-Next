import { NextRequest, NextResponse } from 'next/server'
import { getTariff } from '@/lib/indiaPost'
import { failure, requireCourier } from '@/lib/courierApi'

// GET ?product=SP|BP&weight=&sourcePincode=&destinationPincode=&length=&width=&height=&insurance=&pod=1
export async function GET(req: NextRequest) {
  const auth = await requireCourier(req)
  if (auth instanceof NextResponse) return auth
  const q = Object.fromEntries(new URL(req.url).searchParams)
  const weight = Math.round(Number(q.weight))
  if (!(weight >= 1 && weight <= 35000)) return NextResponse.json({ error: 'Weight must be a whole number of grams (1-35000)' }, { status: 400 })
  if (!/^\d{6}$/.test(q.sourcePincode || '') || !/^\d{6}$/.test(q.destinationPincode || '')) {
    return NextResponse.json({ error: 'Source and destination pincode must be 6 digits' }, { status: 400 })
  }
  try {
    const tariff = await getTariff({
      product: q.product === 'BP' ? 'BP' : 'SP', weight, sourcePincode: q.sourcePincode, destinationPincode: q.destinationPincode,
      length: q.length || 0, width: q.width || 0, height: q.height || 0, insurance: q.insurance, pod: q.pod === '1',
    })
    return NextResponse.json({ tariff })
  } catch (err) {
    return failure(err, 'tariff failed')
  }
}
