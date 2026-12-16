'use client'

import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Search, History, Loader2, X, CalendarClock } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { formatDateTime, daysUntil } from './utils'
import type { SavedBid } from './types'
import ConfirmModal from '../UI/ConfirmModal'

interface StatusRow { code: string; value: string; needsReason: boolean; stage: 'BEFORE' | 'AFTER' | 'BOTH' }
interface Reason { id: string; reason: string; statusCodes: string[]; isActive: boolean }
interface Latest { bidId: string; reasonText: string | null; remarks: string | null; changedBy: string | null; changedOn: string }
interface Hist { id: string; fromStatus: string | null; toStatus: string; reasonText: string | null; remarks: string | null; changedBy: string | null; changedOn: string }

const paramOf = (b: SavedBid, name: string) => b.parameters?.find(p => p.parameterName.trim().toLowerCase() === name)?.parameterValue?.trim() || ''

export default function BidStatus() {
  const { state } = useApp()
  const dark = state.darkMode
  const [bids, setBids] = useState<SavedBid[]>([])
  const [statuses, setStatuses] = useState<StatusRow[]>([])
  const [reasons, setReasons] = useState<Reason[]>([])
  const [latest, setLatest] = useState<Record<string, Latest>>({})
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'active' | 'completed'>('active')
  const [q, setQ] = useState('')
  const [from, setFrom] = useState(''); const [to, setTo] = useState('')
  const [cat, setCat] = useState(''); const [stat, setStat] = useState(''); const [assignee, setAssignee] = useState('')
  const [ask, setAsk] = useState<{ bid: SavedBid; status: StatusRow } | null>(null)
  const [reasonId, setReasonId] = useState(''); const [remarks, setRemarks] = useState('')
  const [saving, setSaving] = useState(false)
  const [hist, setHist] = useState<{ bid: SavedBid; rows: Hist[] } | null>(null)

  async function load() {
    try {
      const [b, s, r, l] = await Promise.all([axios.get('/api/bids'), axios.get('/api/bid-status/settings'), axios.get('/api/bid-reasons'), axios.get('/api/bid-status/latest')])
      setBids(b.data); setStatuses(s.data.statuses); setReasons(r.data); setLatest(l.data)
    } catch { toast.error('Could not load bids') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const stOf = (code?: string | null) => statuses.find(s => s.code === code)
  const isDone = (b: SavedBid) => !!b.isCompleted
  // Before a bid is marked complete only the "before" statuses are offered; afterwards only the "after" ones.
  const optionsFor = (b: SavedBid) => statuses.filter(s => s.stage === 'BOTH' || (s.stage === 'AFTER') === isDone(b) || s.code === b.bidStatus)
  const [completeAsk, setCompleteAsk] = useState<{ bid: SavedBid; complete: boolean } | null>(null)
  const setComplete = (bid: SavedBid, complete: boolean) => setCompleteAsk({ bid, complete })
  async function doComplete() {
    if (!completeAsk) return
    const { bid: b, complete } = completeAsk
    setCompleteAsk(null)
    try {
      const r = await axios.post(`/api/bids/${b.id}/complete`, { complete })
      toast.success(complete ? 'Bid marked complete' : 'Bid re-opened' + (r.data.statusCleared ? ' (status cleared, choose a new one)' : ''))
      await load()
    } catch (e) { toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Could not update the bid') }
  }

  const categories = useMemo(() => Array.from(new Set(bids.map(b => paramOf(b, 'category')).filter(Boolean))).sort(), [bids])
  const assignees = useMemo(() => Array.from(new Set(bids.flatMap(b => (b.uploadedBy || '').split(',').map(s => s.trim()).filter(Boolean)))).sort(), [bids])

  const base = useMemo(() => bids.filter(b => {
    const text = q.trim().toLowerCase()
    if (text && !`${b.title} ${b.gemOrderId || ''} ${b.department || ''}`.toLowerCase().includes(text)) return false
    if (from && (!b.bidEndDate || new Date(b.bidEndDate) < new Date(from))) return false
    if (to && (!b.bidEndDate || new Date(b.bidEndDate) > new Date(`${to}T23:59:59`))) return false
    if (cat && paramOf(b, 'category') !== cat) return false
    if (stat === '__none' ? !!b.bidStatus : stat && b.bidStatus !== stat) return false
    if (assignee && !((b.uploadedBy || '').split(',').map(s => s.trim()).includes(assignee) || (b.uploadedBy || '').includes('All Users'))) return false
    return true
  }), [bids, q, from, to, cat, stat, assignee])

  const active = base.filter(b => !isDone(b))
  const done = base.filter(isDone)
  const shown = tab === 'active' ? active : done
  const awaiting = bids.filter(b => isDone(b) && !b.bidStatus).length

  function pick(bid: SavedBid, code: string) {
    const st = stOf(code); if (!st || code === bid.bidStatus) return
    if (st.needsReason) { setAsk({ bid, status: st }); setReasonId(''); setRemarks(''); return }
    submit(bid, st, '', '')
  }
  async function submit(bid: SavedBid, st: StatusRow, rid: string, rem: string) {
    setSaving(true)
    try {
      await axios.post(`/api/bids/${bid.id}/status`, { status: st.code, reasonId: rid || undefined, remarks: rem })
      toast.success(`Status: ${st.value}`)
      setAsk(null); await load()
    } catch (e) { toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Could not change the status') } finally { setSaving(false) }
  }
  async function openHist(bid: SavedBid) {
    try { setHist({ bid, rows: (await axios.get(`/api/bids/${bid.id}/status`)).data }) } catch { toast.error('Could not load history') }
  }

  const card = dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
  const text = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const inp = `px-3 py-2 rounded-lg border text-xs ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const nameOf = (c?: string | null) => c === '__COMPLETED' ? 'Marked complete' : c === '__REOPENED' ? 'Re-opened' : stOf(c)?.value || c || ''
  const options = ask ? reasons.filter(r => r.isActive && (r.statusCodes.length === 0 || r.statusCodes.includes(ask.status.code))) : []

  return (
    <div className="space-y-5 pb-16">
      <div>
        <h2 className={`text-2xl font-bold ${text}`}>Bid Status</h2>
        <p className={`text-sm ${sub}`}>Give a status while the bid is being prepared, then click "Mark complete". Once complete, the bid moves to the Completed tab and gets the after-complete statuses (Won, Lost, Awarded...).</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[['Total bids', bids.length, 'text-gray-700'], ['Active', bids.filter(b => !isDone(b)).length, 'text-blue-600'], ['Completed, no status yet', awaiting, 'text-amber-600'], ['Completed', bids.filter(isDone).length, 'text-emerald-600']].map(([l, n, c]) => (
          <div key={String(l)} className={`${card} border rounded-2xl p-4`}><p className={`text-xs font-semibold ${sub}`}>{l}</p><p className={`text-2xl font-bold ${c}`}>{n}</p></div>
        ))}
      </div>

      <div className={`${card} border rounded-2xl p-3 flex flex-wrap items-end gap-3`}>
        <div className="relative"><Search size={13} className={`absolute left-2.5 top-1/2 -translate-y-1/2 ${sub}`} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search bid, number, department" className={`${inp} !pl-8 w-56`} /></div>
        <label className={`text-[11px] font-semibold ${sub}`}>Last date from<input type="date" value={from} onChange={e => setFrom(e.target.value)} className={`${inp} block mt-0.5`} /></label>
        <label className={`text-[11px] font-semibold ${sub}`}>to<input type="date" value={to} onChange={e => setTo(e.target.value)} className={`${inp} block mt-0.5`} /></label>
        <select value={cat} onChange={e => setCat(e.target.value)} className={`${inp} max-w-[200px]`}><option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        <select value={stat} onChange={e => setStat(e.target.value)} className={inp}><option value="">All statuses</option><option value="__none">No status yet</option><optgroup label="Before complete">{statuses.filter(s => s.stage !== 'AFTER').map(s => <option key={s.code} value={s.code}>{s.value}</option>)}</optgroup><optgroup label="After complete">{statuses.filter(s => s.stage === 'AFTER').map(s => <option key={s.code} value={s.code}>{s.value}</option>)}</optgroup></select>
        <select value={assignee} onChange={e => setAssignee(e.target.value)} className={inp}><option value="">Assigned to: anyone</option>{assignees.filter(a => a !== 'All Users').map(a => <option key={a}>{a}</option>)}</select>
        {(q || from || to || cat || stat || assignee) && <button onClick={() => { setQ(''); setFrom(''); setTo(''); setCat(''); setStat(''); setAssignee('') }} className="text-xs font-semibold text-red-500 flex items-center gap-1"><X size={12} /> Clear</button>}
      </div>

      <div className="flex gap-2">
        {([['active', 'Active', active.length], ['completed', 'Completed', done.length]] as const).map(([k, l, n]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl text-sm font-semibold border ${tab === k ? 'bg-blue-600 text-white border-blue-600' : dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>{l} <span className="opacity-80">({n})</span></button>
        ))}
      </div>

      <div className={`${card} border rounded-2xl overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead><tr className={`text-left ${sub} ${dark ? 'bg-gray-900/40' : 'bg-gray-50'}`}>
            {['#', 'Bid', 'Category', 'Last date', 'Assigned to', 'Status', 'Reason / remarks', 'Updated', ''].map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold whitespace-nowrap">{h}</th>)}
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className={`p-10 text-center ${sub}`}><Loader2 className="inline animate-spin" size={18} /></td></tr>
              : shown.length === 0 ? <tr><td colSpan={9} className={`p-10 text-center ${sub}`}>{tab === 'active' ? 'No active bids.' : 'No completed bids yet.'}</td></tr>
              : shown.map((b, i) => {
                const d = daysUntil(b.bidEndDate); const l = latest[b.id]
                return (
                  <tr key={b.id} className={`border-t align-top ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                    <td className={`px-3 py-3 ${sub}`}>{i + 1}</td>
                    <td className="px-3 py-3 min-w-[180px]"><p className={`font-semibold ${text}`}>{b.title}</p><p className="text-emerald-600 font-mono">{b.gemOrderId}</p></td>
                    <td className={`px-3 py-3 max-w-[180px] ${sub}`}>{paramOf(b, 'category') || '-'}</td>
                    <td className="px-3 py-3 whitespace-nowrap"><p className={text}>{formatDateTime(b.bidEndDate)}</p>
                      {d !== null && <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${d < 0 ? 'bg-gray-200 text-gray-600' : d <= 3 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}><CalendarClock size={9} />{d < 0 ? 'Closed' : d === 0 ? 'Closes today' : `${d}d left`}</span>}</td>
                    <td className={`px-3 py-3 ${sub}`}>{b.uploadedBy || '-'}</td>
                    <td className="px-3 py-3 min-w-[210px]">
                      <select value={b.bidStatus || ''} onChange={e => pick(b, e.target.value)} className={`${inp} w-full font-semibold`}>
                        <option value="" disabled>Select status</option>
                        {optionsFor(b).map(s => <option key={s.code} value={s.code}>{s.value}</option>)}
                      </select>
                    </td>
                    <td className={`px-3 py-3 max-w-[220px] ${sub}`}>{l?.reasonText ? <p className={`font-semibold ${text}`}>{l.reasonText}</p> : null}{l?.remarks && <p className="whitespace-pre-wrap">{l.remarks}</p>}{!l?.reasonText && !l?.remarks && '-'}</td>
                    <td className={`px-3 py-3 whitespace-nowrap ${sub}`}>{l ? <>{l.changedBy}<br />{formatDateTime(l.changedOn)}</> : '-'}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {isDone(b)
                        ? <button onClick={() => setComplete(b, false)} className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-300 text-gray-600 hover:bg-gray-50">Re-open</button>
                        : <button onClick={() => setComplete(b, true)} className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700">Mark complete</button>}
                      <button onClick={() => openHist(b)} title="History" className="ml-1 p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-50 align-middle"><History size={15} /></button>
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={!!completeAsk}
        isDanger={false}
        title={completeAsk?.complete ? 'Mark bid as complete?' : 'Re-open this bid?'}
        message={completeAsk ? (completeAsk.complete ? `"${completeAsk.bid.title}" moves to the Completed tab, where the after-complete statuses can be given.` : `"${completeAsk.bid.title}" goes back to the Active tab.`) : ''}
        confirmText={completeAsk?.complete ? 'Mark complete' : 'Re-open'}
        onConfirm={doComplete}
        onClose={() => setCompleteAsk(null)}
      />

      {ask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => !saving && setAsk(null)}>
          <div onClick={e => e.stopPropagation()} className={`w-full max-w-md rounded-2xl border p-6 space-y-4 shadow-2xl ${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
            <div><p className={`font-bold ${text}`}>{ask.status.value}</p><p className={`text-xs ${sub}`}>{ask.bid.title}</p></div>
            <div>
              <label className={`block text-xs font-semibold mb-1 ${sub}`}>Reason *</label>
              <select value={reasonId} onChange={e => setReasonId(e.target.value)} className={`${inp} w-full !py-2.5`}>
                <option value="">Select a reason...</option>{options.map(r => <option key={r.id} value={r.id}>{r.reason}</option>)}
              </select>
              {options.length === 0 && <p className="text-xs text-red-500 mt-1">No reason is set up for this status. Add one in Masters &gt; Reason Master.</p>}
            </div>
            <div><label className={`block text-xs font-semibold mb-1 ${sub}`}>Remarks (optional)</label>
              <textarea value={remarks} onChange={e => setRemarks(e.target.value)} rows={3} className={`${inp} w-full`} /></div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setAsk(null)} disabled={saving} className={`px-4 py-2 rounded-xl text-sm font-semibold border ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>Cancel</button>
              <button onClick={() => reasonId ? submit(ask.bid, ask.status, reasonId, remarks) : toast.error('Select a reason')} disabled={saving} className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white disabled:opacity-60">{saving ? 'Saving...' : 'Save status'}</button>
            </div>
          </div>
        </div>
      )}

      {hist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setHist(null)}>
          <div onClick={e => e.stopPropagation()} className={`w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl border p-6 shadow-2xl ${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
            <div className="flex justify-between mb-3"><p className={`font-bold ${text}`}>Status history - {hist.bid.title}</p><button onClick={() => setHist(null)}><X size={16} /></button></div>
            {hist.rows.length === 0 ? <p className={`text-sm ${sub}`}>No status change recorded yet.</p> : hist.rows.map(h => (
              <div key={h.id} className={`py-2.5 border-t text-xs ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                <p className={`font-semibold ${text}`}>{h.fromStatus ? `${nameOf(h.fromStatus)} → ` : ''}{nameOf(h.toStatus)}</p>
                {h.reasonText && <p className={sub}>Reason: {h.reasonText}</p>}{h.remarks && <p className={sub}>{h.remarks}</p>}
                <p className={sub}>{h.changedBy} · {formatDateTime(h.changedOn)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
