'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Truck, Plus, RefreshCw, Search, Printer, Loader2, Settings as SettingsIcon, PackageCheck, PackageX, Package } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import Badge from '../UI/Badge'
import EmptyState from '../UI/EmptyState'
import CreateShipmentModal from './CreateShipmentModal'
import ShipmentDetailModal from './ShipmentDetailModal'
import { errMsg, fmtDate, openLabel, statusColor, STATUSES, type Shipment } from './courierUi'

// India Post courier: every shipment booked from this app with its latest tracking status, a button to book a new one,
// and Refresh to pull fresh tracking from India Post.
export default function CourierShipments() {
  const { state } = useApp()
  const { darkMode } = state
  const router = useRouter()
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [labelFor, setLabelFor] = useState<string | null>(null)
  const [configured, setConfigured] = useState(true)

  const card = darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'
  const muted = darkMode ? 'text-gray-400' : 'text-stone-500'
  const textPrimary = darkMode ? 'text-white' : 'text-stone-900'

  const load = useCallback(async () => {
    try {
      const r = await axios.get('/api/courier/india-post/shipments', { params: { search: search || undefined, status: status || undefined } })
      setShipments(r.data.shipments || [])
    } catch (err) { toast.error(errMsg(err)) }
    finally { setLoading(false) }
  }, [search, status])

  // Typing in the search box waits a moment before asking the server.
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t) }, [load, search])
  useEffect(() => { axios.get('/api/courier/india-post/config').then(r => setConfigured(!!r.data.configured)).catch(() => {}) }, [])

  const counts = useMemo(() => ({
    total: shipments.length,
    active: shipments.filter(s => !s.delivered && !s.returned).length,
    delivered: shipments.filter(s => s.delivered).length,
    returned: shipments.filter(s => s.returned).length,
  }), [shipments])

  const refreshAll = async () => {
    setRefreshing(true)
    try {
      const r = await axios.post('/api/courier/india-post/track', {})
      const x = r.data.result
      toast.success(x.checked === 0 ? 'Nothing to refresh' : `Checked ${x.checked}: ${x.updated} updated, ${x.delivered} delivered, ${x.notFound} not tracked yet`)
      await load()
    } catch (err) { toast.error(errMsg(err)) }
    finally { setRefreshing(false) }
  }

  const label = async (barcode: string) => {
    setLabelFor(barcode)
    try { await openLabel(barcode) } catch (err) { toast.error((err as Error).message) }
    finally { setLabelFor(null) }
  }

  const stat = (icon: React.ReactNode, value: number, name: string, tint: string) => (
    <div className={`rounded-2xl border p-4 flex items-center gap-3 ${card}`}>
      <span className={`w-10 h-10 rounded-full flex items-center justify-center ${tint}`}>{icon}</span>
      <div><p className={`text-xl font-semibold tabular-nums ${textPrimary}`}>{value}</p><p className={`text-xs ${muted}`}>{name}</p></div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl font-semibold flex items-center gap-2 ${textPrimary}`}><Truck size={22} /> India Post courier</h1>
          <p className={`text-sm mt-1 ${muted}`}>Book Speed Post and Business Parcel shipments, print labels and track them.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={refreshAll} disabled={refreshing}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border flex items-center gap-2 disabled:opacity-50 ${darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'}`}>
            {refreshing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh tracking
          </button>
          <button onClick={() => setCreateOpen(true)} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2">
            <Plus size={16} /> Create shipment
          </button>
        </div>
      </div>

      {!configured && (
        <div className={`rounded-xl border p-4 text-sm flex items-center justify-between gap-3 flex-wrap ${darkMode ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
          <span>India Post is not set up yet. Add the account login, booking ids and sender address first.</span>
          <button onClick={() => router.push('/courier-settings')} className="font-semibold underline flex items-center gap-1"><SettingsIcon size={14} /> Open Courier Settings</button>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {stat(<Package size={18} />, counts.total, 'Shipments', darkMode ? 'bg-gray-800 text-gray-300' : 'bg-stone-100 text-stone-600')}
        {stat(<Truck size={18} />, counts.active, 'On the way', darkMode ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-600')}
        {stat(<PackageCheck size={18} />, counts.delivered, 'Delivered', darkMode ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-600')}
        {stat(<PackageX size={18} />, counts.returned, 'Returned', darkMode ? 'bg-red-500/10 text-red-400' : 'bg-red-50 text-red-600')}
      </div>

      <div className={`rounded-2xl border ${card}`}>
        <div className="p-4 flex flex-col sm:flex-row gap-3">
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border flex-1 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-stone-50 border-stone-200'}`}>
            <Search size={16} className={muted} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search barcode, receiver, pincode, reference…"
              className={`bg-transparent outline-none text-sm w-full ${darkMode ? 'text-white placeholder-gray-500' : 'text-stone-900 placeholder-stone-400'}`} />
          </div>
          <select value={status} onChange={e => setStatus(e.target.value)}
            className={`px-3 py-2 rounded-xl border text-sm outline-none ${darkMode ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-stone-200 text-stone-900'}`}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {loading ? (
          <p className={`text-sm text-center py-10 ${muted}`}>Loading…</p>
        ) : shipments.length === 0 ? (
          <EmptyState icon={<Truck size={22} />} title={search || status ? 'No shipments match' : 'No shipments yet'}
            hint={search || status ? 'Try a different search or status.' : 'Create your first India Post shipment to get a barcode and a label.'}
            actionLabel={search || status ? undefined : 'Create shipment'} onAction={() => setCreateOpen(true)} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className={`border-b text-left text-xs font-semibold uppercase tracking-wider ${darkMode ? 'border-gray-800 text-gray-400' : 'border-stone-200 text-stone-500'}`}>
                  {['Barcode', 'Receiver', 'Service', 'Weight', 'Charge', 'Status', 'Booked', ''].map(h => <th key={h} className="px-4 py-3">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shipments.map(s => (
                  <tr key={s.barcode} onClick={() => setDetail(s.barcode)}
                    className={`border-b cursor-pointer text-sm transition ${darkMode ? 'border-gray-800 hover:bg-gray-800/50' : 'border-stone-100 hover:bg-stone-50'}`}>
                    <td className="px-4 py-3 font-mono font-medium">{s.barcode}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{s.receiverName}</p>
                      <p className={`text-xs ${muted}`}>{[s.receiverCity, s.receiverPincode].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{s.service === 'BP' ? 'Business Parcel' : 'Speed Post'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{s.weight} g</td>
                    <td className="px-4 py-3 whitespace-nowrap">{s.tariff != null ? `₹${s.tariff}` : '—'}</td>
                    <td className="px-4 py-3">
                      <Badge text={s.status} color={statusColor(s.status)} />
                      {s.lastEvent && <p className={`text-[11px] mt-1 max-w-[180px] truncate ${muted}`} title={s.lastEvent}>{s.lastEvent}</p>}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap text-xs ${muted}`}>{fmtDate(s.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={e => { e.stopPropagation(); label(s.barcode) }} disabled={labelFor === s.barcode} title="Print label"
                        className={`p-2 rounded-lg transition disabled:opacity-50 ${darkMode ? 'hover:bg-gray-700 text-gray-300' : 'hover:bg-stone-100 text-stone-600'}`}>
                        {labelFor === s.barcode ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CreateShipmentModal isOpen={createOpen} onClose={() => setCreateOpen(false)}
        onCreated={barcode => { setCreateOpen(false); load(); setDetail(barcode) }} />
      <ShipmentDetailModal barcode={detail} onClose={() => setDetail(null)} onChanged={load} />
    </div>
  )
}
