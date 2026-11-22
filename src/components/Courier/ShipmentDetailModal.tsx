'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Loader2, RefreshCw, Printer, CheckCircle, AlertCircle, Copy } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import Modal from '../UI/Modal'
import Badge from '../UI/Badge'
import { errMsg, fmtDateTime, openLabel, statusColor, type ShipmentDetail } from './courierUi'

// One shipment: booking details, the stored tracking events (newest first), a Refresh button that asks India Post for
// fresh events, and the address label.
export default function ShipmentDetailModal({ barcode, onClose, onChanged }: { barcode: string | null; onClose: () => void; onChanged: () => void }) {
  const { state } = useApp()
  const { darkMode } = state
  const [s, setS] = useState<ShipmentDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [labelBusy, setLabelBusy] = useState(false)
  const [error, setError] = useState('')
  const muted = darkMode ? 'text-gray-400' : 'text-stone-500'

  const load = useCallback(async () => {
    if (!barcode) return
    setLoading(true); setError('')
    try { setS((await axios.get(`/api/courier/india-post/shipments/${encodeURIComponent(barcode)}`)).data.shipment) }
    catch (err) { setError(errMsg(err)) }
    finally { setLoading(false) }
  }, [barcode])

  useEffect(() => { setS(null); if (barcode) load() }, [barcode, load])

  const refresh = async () => {
    if (!barcode) return
    setRefreshing(true); setError('')
    try {
      await axios.post('/api/courier/india-post/track', { barcodes: [barcode] })
      await load()
      onChanged()
    } catch (err) { setError(errMsg(err)) }
    finally { setRefreshing(false) }
  }

  const label = async () => {
    if (!barcode) return
    setLabelBusy(true); setError('')
    try { await openLabel(barcode) } catch (err) { setError((err as Error).message) }
    finally { setLabelBusy(false) }
  }

  const copy = () => { if (barcode) navigator.clipboard?.writeText(barcode).then(() => toast.success('Barcode copied')) }

  const rows: [string, string][] = s ? [
    ['Service', s.service === 'BP' ? 'Business Parcel' : 'Speed Post'],
    ['Weight', `${s.weight} g`],
    ['Charge', s.tariff != null ? `₹${s.tariff}` : '—'],
    ['Receiver', [s.receiverName, s.receiverMobile].filter(Boolean).join(' · ')],
    ['Address', [s.receiverAddress, s.receiverCity, s.receiverState, s.receiverPincode].filter(Boolean).join(', ')],
    ['Reference', s.reference || '—'],
    ['Booked', `${fmtDateTime(s.createdAt)}${s.createdBy ? ` by ${s.createdBy}` : ''}`],
  ] : []

  return (
    <Modal isOpen={!!barcode} onClose={onClose} title="India Post shipment" size="lg">
      {loading && !s && <p className={`text-sm py-6 text-center ${muted}`}>Loading…</p>}
      {error && (
        <p className={`text-sm rounded-xl border p-3 mb-4 flex items-start gap-2 ${darkMode ? 'bg-red-500/10 border-red-500/30 text-red-300' : 'bg-red-50 border-red-200 text-red-700'}`}>
          <AlertCircle size={15} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
      {s && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <button onClick={copy} title="Copy barcode" className="font-mono text-base font-semibold flex items-center gap-2 hover:opacity-80">
                {s.barcode} <Copy size={13} className={muted} />
              </button>
              <div className="mt-1"><Badge text={s.status} color={statusColor(s.status)} /></div>
            </div>
            <div className="flex gap-2">
              <button onClick={label} disabled={labelBusy}
                className={`px-3 py-2 rounded-xl text-sm font-medium border flex items-center gap-2 disabled:opacity-50 ${darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'}`}>
                {labelBusy ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} Print label
              </button>
              <button onClick={refresh} disabled={refreshing}
                className="px-3 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2 disabled:opacity-60">
                {refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh tracking
              </button>
            </div>
          </div>

          <div className={`rounded-xl border divide-y ${darkMode ? 'border-gray-700 divide-gray-700' : 'border-stone-200 divide-stone-100'}`}>
            {rows.filter(r => r[1]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2 text-sm"><span className={muted}>{k}</span><span className="font-medium text-right break-words">{v}</span></div>
            ))}
          </div>

          <div>
            <p className="font-semibold text-sm mb-3">Tracking</p>
            {s.delivered && <p className="text-sm font-semibold text-emerald-600 flex items-center gap-2 mb-2"><CheckCircle size={15} /> Delivered{s.deliveredAt ? ` on ${fmtDateTime(s.deliveredAt)}` : ''}</p>}
            {s.returned && <p className="text-sm font-semibold text-red-600 flex items-center gap-2 mb-2"><AlertCircle size={15} /> Returned to sender</p>}
            {!s.trackedAt && <p className={`text-sm ${muted}`}>Not fetched yet. Tracking starts once India Post receives the parcel at the booking office. Press Refresh tracking to check.</p>}
            {s.trackedAt && !s.found && <p className={`text-sm ${muted}`}>India Post has no record of this article yet{s.trackError ? ` (${s.trackError})` : ''}.</p>}
            {s.found && (
              <ol className={`relative border-l ml-1.5 space-y-4 ${darkMode ? 'border-gray-700' : 'border-stone-200'}`}>
                {s.events.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="ml-4">
                    <span className={`absolute -left-[5px] w-2.5 h-2.5 rounded-full ${i === 0 ? 'bg-amber-500' : darkMode ? 'bg-gray-600' : 'bg-stone-300'}`} />
                    <p className="text-sm font-semibold">{e.event}{e.rts ? ' (RTS)' : ''}</p>
                    <p className={`text-xs ${muted}`}>{[e.office, fmtDateTime(e.at)].filter(Boolean).join(' · ')}</p>
                    {e.remarks && <p className={`text-xs ${muted}`}>{e.remarks}</p>}
                  </li>
                ))}
              </ol>
            )}
            {s.trackedAt && <p className={`text-[11px] mt-3 ${muted}`}>Last checked {fmtDateTime(s.trackedAt)}</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}
