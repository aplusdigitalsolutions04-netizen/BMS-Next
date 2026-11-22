/* eslint-disable @typescript-eslint/no-explicit-any */
import { query } from '@/lib/db'
import { trackArticles, indiaPostReady, type ArticleSummary } from '@/lib/indiaPost'
import { ensureShipmentsTable, ApiFailure } from '@/lib/indiaPostBooking'

// Keeps the shipments table in step with India Post: stores the full event history per shipment and moves the
// status forward (Booked -> In transit -> Out for delivery -> Delivered / Returned). Runs from the Refresh buttons.

const toDbDateTime = (iso: string | null | undefined) => (iso ? new Date(iso).toISOString().slice(0, 19).replace('T', ' ') : null)

function statusOf(info: ArticleSummary): string {
  if (info.delivered) return 'Delivered'
  if (info.returned) return 'Returned'
  if (info.outForDelivery) return 'Out for delivery'
  if (info.onHold) return 'On hold'
  return 'In transit'
}

export interface SyncResult { checked: number; updated: number; delivered: number; returned: number; notFound: number }

/** Re-checks the given barcodes, or every shipment that is not delivered / returned yet. */
export async function syncTracking(barcodes?: string[]): Promise<SyncResult> {
  await ensureShipmentsTable()
  if (!(await indiaPostReady())) throw new ApiFailure('India Post is not set up (Courier Settings).', 400)

  let rows: any[]
  if (barcodes?.length) {
    rows = []
    for (const b of [...new Set(barcodes.map(x => String(x).trim().toUpperCase()))]) {
      rows.push(...await query<any>('SELECT barcode, status FROM india_post_shipments WHERE barcode = ?', [b]))
    }
  } else {
    rows = await query<any>('SELECT barcode, status FROM india_post_shipments WHERE delivered = 0 AND returned = 0')
  }

  const result: SyncResult = { checked: rows.length, updated: 0, delivered: 0, returned: 0, notFound: 0 }
  if (rows.length === 0) return result

  const tracked = await trackArticles(rows.map(r => r.barcode))
  for (const r of rows) {
    const info = tracked.get(String(r.barcode).trim().toUpperCase())
    if (!info) {
      result.notFound++
      await query(
        `UPDATE india_post_shipments SET found = 0, trackedAt = NOW(), trackError = 'India Post has no record of this article yet (tracking starts once the parcel is received at the booking office)' WHERE barcode = ?`,
        [r.barcode])
      continue
    }
    const latest = info.events[0]
    const status = statusOf(info)
    await query(
      `UPDATE india_post_shipments SET found = 1, status = ?, delivered = ?, returned = ?, events = ?, lastEvent = ?, lastEventAt = ?,
              deliveredAt = ?, trackedAt = NOW(), trackError = NULL WHERE barcode = ?`,
      [status, info.delivered ? 1 : 0, info.returned ? 1 : 0, JSON.stringify(info.events), latest?.event?.slice(0, 200) || null,
        toDbDateTime(latest?.at), info.delivered ? toDbDateTime(info.deliveredAt) : null, r.barcode])
    result.updated++
    if (info.delivered) result.delivered++
    if (info.returned) result.returned++
  }
  return result
}
