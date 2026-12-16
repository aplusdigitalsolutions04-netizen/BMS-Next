'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Loader2, Package, Calculator, AlertCircle } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { logAudit } from '../../utils/auditLogger'
import Modal from '../UI/Modal'
import { errMsg } from './courierUi'

interface Office { office_id: number | string; office_name: string; city_name?: string; state_name?: string }
interface Config {
  bookingReady: boolean
  missing: string[]
  sender: { name?: string; city?: string; pincode?: string }
  dropoffOfficeId?: string
  services: Record<'SP' | 'BP', { ready: boolean; missing: string[]; barcodesLeft: number | null }>
}
interface BidOption { id: string; title: string; gemOrderId: string | null }
interface Tariff { final_amount?: number; base_tariff?: number; total_tax?: number; vas_charges?: number; chargeable_weight?: number; delivery_type?: string }

interface FormState {
  product: 'SP' | 'BP'
  weight: string; length: string; breadth: string; height: string
  insuranceValue: string; codAmount: string; ack: boolean
  receiverName: string; receiverMobile: string; receiverEmail: string
  receiverAddress: string; receiverPincode: string; receiverCity: string; receiverState: string
  officeId: string; reference: string
}

const EMPTY: FormState = {
  product: 'SP', weight: '', length: '', breadth: '', height: '', insuranceValue: '', codAmount: '', ack: false,
  receiverName: '', receiverMobile: '', receiverEmail: '', receiverAddress: '', receiverPincode: '', receiverCity: '', receiverState: '',
  officeId: '', reference: '',
}

const lastPincode = (s: string) => (String(s || '').match(/\b\d{6}\b/g) || []).pop() || ''

// Books an India Post shipment (Speed Post / Business Parcel): asks for the receiver and parcel details, shows the
// tariff, asks for a final yes, then creates it with India Post and gets a barcode.
export default function CreateShipmentModal({ isOpen, onClose, onCreated }: { isOpen: boolean; onClose: () => void; onCreated: (barcode: string) => void }) {
  const { state, dispatch } = useApp()
  const { darkMode, currentUser } = state
  const [cfg, setCfg] = useState<Config | null>(null)
  const [offices, setOffices] = useState<Office[]>([])
  const [bids, setBids] = useState<BidOption[]>([])
  const [f, setF] = useState<FormState>(EMPTY)
  const [tariff, setTariff] = useState<Tariff | null>(null)
  const [tariffBusy, setTariffBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<{ amount: number | null; note: string } | null>(null)
  const [error, setError] = useState('')

  const inputCls = `w-full px-3 py-2 rounded-xl border text-sm outline-none transition focus:ring-2 focus:ring-amber-400/40 ${
    darkMode ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-stone-200 text-stone-900 placeholder-stone-400'}`
  const labelCls = `block text-xs font-medium mb-1 ${darkMode ? 'text-gray-400' : 'text-stone-500'}`
  const muted = darkMode ? 'text-gray-400' : 'text-stone-500'

  const set = <K extends keyof FormState>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const t = e.target as HTMLInputElement
    setF(p => ({ ...p, [k]: (t.type === 'checkbox' ? t.checked : t.value) as FormState[K] }))
  }

  // Fresh form + settings every time the dialog opens.
  useEffect(() => {
    if (!isOpen) return
    setF(EMPTY); setTariff(null); setConfirm(null); setError(''); setCfg(null)
    axios.get('/api/courier/india-post/config').then(r => {
      setCfg(r.data)
      setF(p => ({ ...p, officeId: r.data.dropoffOfficeId || '' }))
      if (/^\d{6}$/.test(r.data.sender?.pincode || '')) {
        axios.get(`/api/courier/india-post/pincode?pincode=${r.data.sender.pincode}`).then(o => setOffices(o.data.offices || [])).catch(() => setOffices([]))
      }
    }).catch(err => setError(errMsg(err)))
    axios.get('/api/bids').then(r => setBids(Array.isArray(r.data) ? r.data : [])).catch(() => setBids([]))
  }, [isOpen])

  // City / state from the receiver pincode (India Post's own pincode data).
  const fillFromPincode = async (pin = f.receiverPincode) => {
    if (!/^\d{6}$/.test(pin)) return
    try {
      const r = await axios.get(`/api/courier/india-post/pincode?pincode=${pin}`)
      const o: Office | undefined = r.data.offices?.[0]
      if (o) setF(p => ({ ...p, receiverCity: p.receiverCity || o.city_name || '', receiverState: p.receiverState || o.state_name || '' }))
    } catch { /* optional helper */ }
  }

  const pickBid = (id: string) => {
    const b = bids.find(x => x.id === id)
    if (b) setF(p => ({ ...p, reference: (b.gemOrderId || b.title || '').slice(0, 80) }))
  }

  const tariffQuery = () => new URLSearchParams({
    product: f.product, weight: f.weight, sourcePincode: cfg?.sender?.pincode || '', destinationPincode: f.receiverPincode,
    length: f.length, width: f.breadth, height: f.height, insurance: f.insuranceValue,
  })

  const checkTariff = async () => {
    setTariffBusy(true); setError(''); setTariff(null)
    try { setTariff((await axios.get(`/api/courier/india-post/tariff?${tariffQuery()}`)).data.tariff) }
    catch (err) { setError(errMsg(err)) }
    finally { setTariffBusy(false) }
  }

  // Before booking: work out what it will cost and ask for a final yes.
  const askToBook = async () => {
    setError(''); setTariffBusy(true)
    let amount: number | null = null
    let note = ''
    try {
      const t: Tariff = (await axios.get(`/api/courier/india-post/tariff?${tariffQuery()}`)).data.tariff
      setTariff(t)
      amount = t?.final_amount ?? null
      note = `base ₹${t?.base_tariff}, tax ₹${t?.total_tax} · chargeable ${t?.chargeable_weight} g`
    } catch (err) {
      note = `Tariff could not be checked: ${errMsg(err)}`
    } finally { setTariffBusy(false) }
    setConfirm({ amount, note })
  }

  const submit = async () => {
    setConfirm(null); setBusy(true); setError('')
    try {
      const r = await axios.post('/api/courier/india-post/shipments', f)
      const s = r.data.shipment
      toast.success(`Shipment created: ${s.barcode}`)
      logAudit({ userId: currentUser.id, userName: currentUser.fullName, action: 'Create', module: 'Courier', details: `India Post shipment ${s.barcode} created for ${f.receiverName}` }, dispatch)
      onCreated(s.barcode)
    } catch (err) {
      const problems = (err as { response?: { data?: { problems?: string[] } } })?.response?.data?.problems
      setError(Array.isArray(problems) && problems.length ? problems.join('. ') : errMsg(err))
    } finally { setBusy(false) }
  }

  const isParcel = f.product === 'BP' || Number(f.weight) >= 500
  const officeName = offices.find(o => String(o.office_id) === String(f.officeId))?.office_name || f.officeId

  const rows: [string, string][] = [
    ['Service', f.product === 'BP' ? 'Business Parcel' : 'Speed Post'],
    ['Receiver', f.receiverName],
    ['Deliver to', `${f.receiverCity} ${f.receiverState} ${f.receiverPincode}`.replace(/\s+/g, ' ').trim()],
    ['Weight', f.weight ? `${f.weight} g` : ''],
    ['Drop-off office', officeName],
    ['COD amount', f.codAmount ? `₹${f.codAmount}` : ''],
    ['Insurance value', f.insuranceValue ? `₹${f.insuranceValue}` : ''],
  ]

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!busy) onClose() }} title="Create India Post shipment" size="lg">
      {!cfg ? (
        <p className={`text-sm py-6 text-center ${muted}`}>{error || 'Loading…'}</p>
      ) : !cfg.bookingReady ? (
        <div className={`rounded-xl border p-4 text-sm ${darkMode ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
          India Post booking is not set up. Fill in <b>Courier Settings</b>. Missing: {cfg.missing.join(', ')}.
        </div>
      ) : confirm ? (
        <div className="space-y-4">
          <p className="font-semibold">Book this India Post shipment?</p>
          <div className={`rounded-xl border divide-y ${darkMode ? 'border-gray-700 divide-gray-700' : 'border-stone-200 divide-stone-100'}`}>
            {rows.filter(r => r[1]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2 text-sm"><span className={muted}>{k}</span><span className="font-medium text-right">{v}</span></div>
            ))}
            <div className="flex justify-between gap-4 px-4 py-3 text-sm">
              <span className={muted}>Estimated charge</span>
              <span className="font-semibold text-right">{confirm.amount != null ? `₹${confirm.amount}` : 'not available'}</span>
            </div>
          </div>
          {confirm.note && <p className={`text-xs ${muted}`}>{confirm.note}</p>}
          <p className={`text-xs ${muted}`}>This uses one barcode from your India Post series and cannot be undone here.</p>
          <div className="flex gap-3">
            <button onClick={() => setConfirm(null)} className={`flex-1 py-2.5 rounded-xl text-sm font-medium border ${darkMode ? 'border-gray-700 text-gray-300 hover:bg-gray-800' : 'border-stone-200 text-stone-600 hover:bg-stone-50'}`}>Back</button>
            <button onClick={submit} disabled={busy} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />} Book shipment
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className={`text-xs ${muted}`}>
            From: {cfg.sender.name}, {cfg.sender.city} {cfg.sender.pincode}{cfg.services[f.product]?.barcodesLeft != null ? ` · ${cfg.services[f.product].barcodesLeft} barcodes left` : ''}
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Service</label>
              <select className={inputCls} value={f.product} onChange={set('product')}>
                <option value="SP">Speed Post (SPP){cfg.services.SP.ready ? '' : ' - not set up'}</option>
                <option value="BP">Business Parcel (IPP){cfg.services.BP.ready ? '' : ' - not set up'}</option>
              </select>
            </div>
            <div><label className={labelCls}>Weight (grams) *</label><input className={inputCls} inputMode="numeric" value={f.weight} onChange={set('weight')} placeholder="e.g. 750" /></div>
            <div><label className={labelCls}>Insurance value (₹)</label><input className={inputCls} inputMode="numeric" value={f.insuranceValue} onChange={set('insuranceValue')} placeholder="optional" /></div>
            <div><label className={labelCls}>COD amount (₹)</label><input className={inputCls} inputMode="numeric" value={f.codAmount} onChange={set('codAmount')} placeholder="optional" /></div>
            {isParcel && (
              <>
                <div><label className={labelCls}>Length (cm)</label><input className={inputCls} inputMode="decimal" value={f.length} onChange={set('length')} /></div>
                <div><label className={labelCls}>Breadth (cm)</label><input className={inputCls} inputMode="decimal" value={f.breadth} onChange={set('breadth')} /></div>
                <div><label className={labelCls}>Height (cm)</label><input className={inputCls} inputMode="decimal" value={f.height} onChange={set('height')} /></div>
              </>
            )}
            <div className="col-span-2">
              <label className={labelCls}>Drop-off office</label>
              <select className={inputCls} value={f.officeId} onChange={set('officeId')}>
                {f.officeId && !offices.some(o => String(o.office_id) === String(f.officeId)) && <option value={f.officeId}>{f.officeId}</option>}
                {offices.map(o => <option key={o.office_id} value={o.office_id}>{o.office_name} ({o.office_id})</option>)}
              </select>
            </div>
          </div>

          <p className={`text-xs font-semibold uppercase tracking-wide ${muted}`}>Receiver</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="col-span-2"><label className={labelCls}>Name *</label><input className={inputCls} value={f.receiverName} onChange={set('receiverName')} /></div>
            <div className="col-span-2"><label className={labelCls}>Mobile (10 digits) *</label><input className={inputCls} inputMode="numeric" value={f.receiverMobile} onChange={set('receiverMobile')} /></div>
            <div className="col-span-2 md:col-span-4"><label className={labelCls}>Address *</label><textarea className={`${inputCls} resize-none`} rows={2} value={f.receiverAddress} onChange={e => { set('receiverAddress')(e); const p = lastPincode(e.target.value); if (p && !f.receiverPincode) setF(x => ({ ...x, receiverPincode: p })) }} /></div>
            <div><label className={labelCls}>Pincode *</label><input className={inputCls} inputMode="numeric" maxLength={6} value={f.receiverPincode} onChange={set('receiverPincode')} onBlur={() => fillFromPincode()} /></div>
            <div><label className={labelCls}>City *</label><input className={inputCls} value={f.receiverCity} onChange={set('receiverCity')} /></div>
            <div><label className={labelCls}>State</label><input className={inputCls} value={f.receiverState} onChange={set('receiverState')} /></div>
            <div><label className={labelCls}>Email</label><input className={inputCls} value={f.receiverEmail} onChange={set('receiverEmail')} placeholder="optional" /></div>
            <div className="col-span-2">
              <label className={labelCls}>Reference (shown on the shipment)</label>
              <input className={inputCls} value={f.reference} onChange={set('reference')} placeholder="e.g. GeM order / bid number" />
            </div>
            <div className="col-span-2">
              <label className={labelCls}>Fill reference from a saved bid</label>
              <select className={inputCls} value="" onChange={e => pickBid(e.target.value)}>
                <option value="">Choose a bid…</option>
                {bids.map(b => <option key={b.id} value={b.id}>{b.gemOrderId ? `${b.gemOrderId} · ` : ''}{b.title}</option>)}
              </select>
            </div>
            <label className={`flex items-center gap-2 text-sm ${muted}`}><input type="checkbox" checked={f.ack} onChange={set('ack')} /> Acknowledgement (ACK)</label>
          </div>

          {!cfg.services[f.product]?.ready && (
            <p className={`text-sm rounded-xl border p-3 ${darkMode ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
              {f.product === 'BP' ? 'Business Parcel (IPP)' : 'Speed Post (SPP)'} is not set up yet. Missing in Courier Settings: {cfg.services[f.product]?.missing.join(', ')}.
            </p>
          )}
          {tariff && (
            <div className={`text-sm rounded-xl border p-3 ${darkMode ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
              <b>₹{tariff.final_amount}</b> total (base ₹{tariff.base_tariff}, tax ₹{tariff.total_tax}
              {typeof tariff.vas_charges === 'number' ? `, extras ₹${tariff.vas_charges}` : ''}) · chargeable {tariff.chargeable_weight} g · {tariff.delivery_type}
            </div>
          )}
          {error && (
            <p className={`text-sm rounded-xl border p-3 flex items-start gap-2 ${darkMode ? 'bg-red-500/10 border-red-500/30 text-red-300' : 'bg-red-50 border-red-200 text-red-700'}`}>
              <AlertCircle size={15} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          <div className="flex gap-3 justify-end pt-1">
            <button onClick={checkTariff} disabled={tariffBusy || busy || !f.weight || !f.receiverPincode}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium border flex items-center gap-2 disabled:opacity-50 ${darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'}`}>
              {tariffBusy ? <Loader2 size={15} className="animate-spin" /> : <Calculator size={15} />} Check tariff
            </button>
            <button onClick={askToBook} disabled={busy || tariffBusy || !cfg.services[f.product]?.ready}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2 disabled:opacity-60">
              {busy || tariffBusy ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />} Create shipment
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
