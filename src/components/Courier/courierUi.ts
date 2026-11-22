import axios from 'axios'

export interface Shipment {
  barcode: string
  service: 'SP' | 'BP'
  articleType: string
  weight: number
  tariff: number | string | null
  reference: string | null
  receiverName: string | null
  receiverMobile: string | null
  receiverCity: string | null
  receiverState: string | null
  receiverPincode: string | null
  status: string
  found: number | boolean
  delivered: number | boolean
  returned: number | boolean
  lastEvent: string | null
  lastEventAt: string | null
  deliveredAt: string | null
  trackedAt: string | null
  trackError: string | null
  createdBy: string | null
  createdAt: string
}

export interface TrackEvent { at: string | null; event: string; office: string | null; remarks: string; rts: boolean }

export interface ShipmentDetail extends Shipment {
  events: TrackEvent[]
  sender: { name?: string; city?: string; pincode?: string }
  receiverAddress: string
  insuranceValue: number | string
  codAmount: number | string
  ack: boolean
  length: string
  breadth: string
  height: string
}

/** Message from an axios error: the API's { error } text first. */
export function errMsg(err: unknown): string {
  const e = err as { response?: { data?: { error?: string; message?: string } }; message?: string }
  return e?.response?.data?.error || e?.response?.data?.message || e?.message || 'Something went wrong'
}

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : ''

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : ''

const STATUS_COLORS: Record<string, string> = {
  Booked: '#64748b',
  'In transit': '#d97706',
  'Out for delivery': '#2563eb',
  'On hold': '#9333ea',
  Delivered: '#16a34a',
  Returned: '#dc2626',
}
export const statusColor = (status: string) => STATUS_COLORS[status] || '#64748b'
export const STATUSES = Object.keys(STATUS_COLORS)

/** Fetches the label PDF (needs the auth header, so not a plain link) and opens it in a new tab. */
export async function openLabel(barcode: string): Promise<void> {
  try {
    const res = await axios.get(`/api/courier/india-post/shipments/${encodeURIComponent(barcode)}/label`, { responseType: 'blob' })
    window.open(URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' })), '_blank', 'noopener')
  } catch (err) {
    // With responseType blob the JSON error body arrives as a Blob.
    const data = (err as { response?: { data?: unknown } })?.response?.data
    if (data instanceof Blob) {
      let msg = ''
      try { msg = JSON.parse(await data.text()).error } catch { /* keep default */ }
      throw new Error(msg || 'Could not get the label')
    }
    throw new Error(errMsg(err))
  }
}
