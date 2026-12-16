'use client'

import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import * as XLSX from 'xlsx'
import toast from 'react-hot-toast'
import { Save, Download, Loader2, RefreshCw, Wand2, Calculator, Search, Plus, X, GripVertical, ChevronLeft, ChevronRight } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import type { SavedBid } from '../Bids/types'
import ConfirmModal from '../UI/ConfirmModal'
import PromptModal from '../UI/PromptModal'
import { hasPerm } from '../../utils/permissions';

interface Row {
  bidId?: string
  itemName: string; spec: string; additional: string; location: string; qty: number
  landing: number | null
  gstPct: number | null        // null = use the sheet default
  freight: number | null       // rupees per unit; null = use the sheet default
  marginPct: number | null     // % on landing price; null = use the sheet default
  extra?: Record<string, string>   // values of the extra columns added by the user (key = column id)
}
interface Defaults { gstPct: number; freight: number; marginPct: number }
const DEFAULTS: Defaults = { gstPct: 18, freight: 0, marginPct: 10 }

// Columns of the table. The built-in ones can be moved; the extra ones (added by the user) can also be renamed / removed.
interface Col { id: string; label: string; custom?: boolean; kind?: 'text' | 'number' }
const BUILTIN: Col[] = [
  { id: 'sn', label: 'S. No.' }, { id: 'bidNo', label: 'Bid No.' }, { id: 'itemName', label: 'Product Name' }, { id: 'spec', label: 'Specification' },
  { id: 'additional', label: 'Additional Details' }, { id: 'location', label: 'Location' }, { id: 'qty', label: 'Qty' },
  { id: 'landing', label: 'Landing Price' }, { id: 'gst', label: 'GST %' }, { id: 'freight', label: 'Freight' }, { id: 'margin', label: 'Margin %' },
  { id: 'unit', label: 'Unit Price' }, { id: 'total', label: 'Total Price' },
]
// Saved layout = the ordered list of columns. Built-in columns missing from an old save are put back at the end.
function mergeLayout(saved: Col[] | undefined): Col[] {
  if (!saved?.length) return BUILTIN
  const out = saved.filter(c => c.custom || BUILTIN.some(b => b.id === c.id)).map(c => (c.custom ? c : { ...BUILTIN.find(b => b.id === c.id)!, label: c.label || BUILTIN.find(b => b.id === c.id)!.label }))
  BUILTIN.forEach(b => { if (!out.some(c => c.id === b.id)) out.push(b) })
  return out
}

const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const numOrNull = (v: string) => (v.trim() === '' || isNaN(Number(v)) ? null : Number(v))
const norm = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Price of one unit and of the whole line:  base = landing + freight + margin% of landing;  unit = base + GST% of base;  total = unit x qty
export function lineTotals(r: Row, d: Defaults) {
  const landing = r.landing ?? 0
  const gst = r.gstPct ?? d.gstPct, fr = r.freight ?? d.freight, mg = r.marginPct ?? d.marginPct
  const margin = landing * mg / 100
  const base = landing + fr + margin
  const gstAmt = base * gst / 100
  const unit = base + gstAmt
  return { gst, fr, mg, margin, gstAmt, unit, total: unit * (r.qty || 0) }
}

// The bid's AI-extracted parameters hold items as "Item Name 1", "Item Quantity 1", "Item Specifications 1", ...
function rowsFromBid(bid: SavedBid): Row[] {
  const params = bid.parameters || []
  const get = (name: string) => params.find(p => p.parameterName.trim().toLowerCase() === name.toLowerCase())?.parameterValue?.trim() || ''
  const location = get('Bid Address') || get('Consignee Address') || get('Delivery Address') || ''
  const category = get('Category')
  const count = Math.max(0, ...params.map(p => Number(/^item name (\d+)$/i.exec(p.parameterName.trim())?.[1] || 0)))
  const rows: Row[] = []
  for (let n = 1; n <= count; n++) {
    rows.push({
      bidId: bid.id, itemName: get(`Item Name ${n}`), spec: get(`Item Specifications ${n}`) || get(`Item Specification ${n}`),
      additional: category, location, qty: Number(String(get(`Item Quantity ${n}`)).replace(/[^\d.]/g, '')) || 1,
      landing: null, gstPct: null, freight: null, marginPct: null,
    })
  }
  return rows
}

// A cell that shows the sheet default until you type your own value in it (then it is highlighted).
// Defined outside PricingSheet so typing does not remount the input and drop focus.
function Cell({ value, def, onChange, w = 'w-20', dark }: { value: number | null; def?: number; onChange: (v: number | null) => void; w?: string; dark: boolean }) {
  const base = `px-2 py-1.5 rounded-lg border text-xs ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  return (
    <input type="number" min="0" value={value ?? ''} placeholder={def !== undefined ? String(def) : ''} onChange={e => onChange(numOrNull(e.target.value))}
      className={`${base} ${w} ${value !== null && def !== undefined ? (dark ? '!border-amber-500 !bg-amber-900/20' : '!border-amber-400 !bg-amber-50') : ''}`} />
  )
}

export default function PricingSheet() {
  const { state } = useApp()
  const dark = state.darkMode
  const [bids, setBids] = useState<SavedBid[]>([])
  const [bidId, setBidId] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [defaults, setDefaults] = useState<Defaults>(DEFAULTS)
  const [cols, setCols] = useState<Col[]>(BUILTIN)
  const [dragId, setDragId] = useState<string | null>(null)
  const [newCol, setNewCol] = useState<{ label: string; kind: 'text' | 'number' } | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [bulkField, setBulkField] = useState<'gstPct' | 'freight' | 'marginPct'>('marginPct')
  const [bulkValue, setBulkValue] = useState('')
  const [dirty, setDirty] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => { axios.get('/api/bids').then(r => setBids(r.data)).catch(() => toast.error('Could not load bids')) }, [])
  const bid = bids.find(b => b.id === bidId) || null            // null while "All bids" is shown
  const ALL = '__all'
  const bidNoOf = (r: Row) => bids.find(b => b.id === (r.bidId || bidId))?.gemOrderId || ''
  useEffect(() => { if (bids.length && !bidId) openBid(ALL) }, [bids])   // eslint-disable-line react-hooks/exhaustive-deps

  // One saved sheet per bid; "All bids" lays every bid's products out together in one table.
  async function openBid(id: string) {
    setBidId(id); setSelected(new Set()); setRows([]); setDirty(false); setSearch('')
    if (!id) return
    setLoading(true)
    try {
      const list = id === ALL ? bids : bids.filter(x => x.id === id)
      const sheets = await Promise.all(list.map(async b => ({ b, saved: (await axios.get(`/api/pricing-sheets/${b.id}`)).data })))
      const first = sheets.find(x => x.saved.saved)
      setRows(sheets.flatMap(({ b, saved }) => saved.saved ? (saved.rows as Row[]).map(r => ({ ...r, bidId: r.bidId || b.id })) : rowsFromBid(b)))
      setDefaults({ ...DEFAULTS, ...(first?.saved.defaults || {}) })
      setCols(mergeLayout(first?.saved.defaults?.layout))
    } catch { toast.error('Could not open the pricing sheet') } finally { setLoading(false) }
  }

  const upd = (i: number, patch: Partial<Row>) => { setRows(p => p.map((r, j) => j === i ? { ...r, ...patch } : r)); setDirty(true) }

  function applyBulk(scope: 'all' | 'selected') {
    const v = numOrNull(bulkValue)
    if (v === null) { toast.error('Enter a number first'); return }
    if (scope === 'selected' && selected.size === 0) { toast.error('Tick the products you want to change'); return }
    if (scope === 'all') {
      setDefaults(d => ({ ...d, [bulkField]: v }))
      setRows(p => p.map(r => ({ ...r, [bulkField]: null })))      // every product follows the new sheet-wide value
    } else {
      setRows(p => p.map((r, i) => selected.has(i) ? { ...r, [bulkField]: v } : r))
    }
    setDirty(true)
    toast.success(scope === 'all' ? 'Applied to all products' : `Applied to ${selected.size} product(s)`)
  }

  async function fillFromLanding() {
    try {
      const items: { itemMfm: string | null; model: string | null; landingPrice: number | string | null }[] = (await axios.get('/api/landing-items')).data
      let filled = 0
      setRows(p => p.map(r => {
        if (r.landing != null) return r
        const hay = norm(`${r.itemName} ${r.spec}`)
        const hit = items.find(i => i.landingPrice != null && i.model && hay.includes(norm(i.model)))
          || items.find(i => i.landingPrice != null && i.itemMfm && norm(i.itemMfm).length > 3 && norm(r.itemName).includes(norm(i.itemMfm)))
        if (!hit) return r
        filled++
        return { ...r, landing: Number(hit.landingPrice) }
      }))
      setDirty(true)
      toast[filled ? 'success' : 'error'](filled ? `Landing price filled for ${filled} product(s)` : 'No matching item found in the Landing Sheet')
    } catch { toast.error('Could not read the Landing Sheet') }
  }

  async function save() {
    if (!bidId) return
    setSaving(true)
    try {
      const ids = Array.from(new Set(rows.map(r => r.bidId || bidId)))
      await Promise.all(ids.map(id => axios.put(`/api/pricing-sheets/${id}`, { defaults: { ...defaults, layout: cols }, rows: rows.filter(r => (r.bidId || bidId) === id) })))
      setDirty(false); toast.success('Pricing sheet saved')
    } catch { toast.error('Could not save') } finally { setSaving(false) }
  }

  function moveCol(id: string, toId: string) {
    if (id === toId) return
    setCols(p => { const from = p.findIndex(c => c.id === id), to = p.findIndex(c => c.id === toId); if (from < 0 || to < 0) return p; const n = [...p]; const [m] = n.splice(from, 1); n.splice(to, 0, m); return n })
    setDirty(true)
  }
  function shiftCol(id: string, dir: -1 | 1) {
    setCols(p => { const i = p.findIndex(c => c.id === id), j = i + dir; if (i < 0 || j < 0 || j >= p.length) return p; const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n }); setDirty(true)
  }
  function addCol() {
    if (!newCol?.label.trim()) { toast.error('Enter the column name'); return }
    setCols(p => [...p, { id: `x${Date.now().toString(36)}`, label: newCol.label.trim(), custom: true, kind: newCol.kind }]); setNewCol(null); setDirty(true)
  }
  const [colToRemove, setColToRemove] = useState<Col | null>(null)
  const [colToRename, setColToRename] = useState<Col | null>(null)
  function removeCol() {
    const c = colToRemove; setColToRemove(null)
    if (c) { setCols(p => p.filter(x => x.id !== c.id)); setDirty(true) }
  }
  function renameCol(v: string) {
    const c = colToRename; setColToRename(null)
    if (c) { setCols(p => p.map(x => x.id === c.id ? { ...x, label: v } : x)); setDirty(true) }
  }
  const setExtra = (i: number, id: string, v: string) => { setRows(p => p.map((r, j) => j === i ? { ...r, extra: { ...(r.extra || {}), [id]: v } } : r)); setDirty(true) }
  const extraSum = (id: string) => rows.reduce((s, r) => s + (Number(r.extra?.[id]) || 0), 0)

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = rows.map((r, i) => ({ r, i }))
    if (!q) return all
    return all.filter(({ r }) => [bidNoOf(r), r.itemName, r.spec, r.additional, r.location, ...Object.values(r.extra || {})].some(v => String(v || '').toLowerCase().includes(q)))
  }, [rows, search, bids]) // eslint-disable-line react-hooks/exhaustive-deps

  const grand = useMemo(() => rows.reduce((s, r) => s + lineTotals(r, defaults).total, 0), [rows, defaults])

  function exportXlsx() {
    const val = (r: Row, i: number, c: Col): string | number => {
      const t = lineTotals(r, defaults)
      if (c.custom) return c.kind === 'number' ? (r.extra?.[c.id] === undefined || r.extra[c.id] === '' ? '' : Number(r.extra[c.id])) : (r.extra?.[c.id] || '')
      switch (c.id) {
        case 'sn': return i + 1
        case 'bidNo': return bidNoOf(r)
        case 'itemName': return r.itemName
        case 'spec': return r.spec
        case 'additional': return r.additional
        case 'location': return r.location
        case 'qty': return r.qty
        case 'landing': return r.landing ?? ''
        case 'gst': return t.gst
        case 'freight': return t.fr
        case 'margin': return t.mg
        case 'unit': return r.landing == null ? '' : Number(t.unit.toFixed(2))
        case 'total': return r.landing == null ? '' : Number(t.total.toFixed(2))
      }
      return ''
    }
    const data: Record<string, string | number>[] = rows.map((r, i) => Object.fromEntries(cols.map(c => [c.label, val(r, i, c)])))
    const totalRow: Record<string, string | number> = Object.fromEntries(cols.map(c => [c.label, '']))
    const nameCol = cols.find(c => c.id === 'itemName'); if (nameCol) totalRow[nameCol.label] = 'GRAND TOTAL'
    const totCol = cols.find(c => c.id === 'total'); if (totCol) totalRow[totCol.label] = Number(grand.toFixed(2))
    cols.filter(c => c.custom && c.kind === 'number').forEach(c => { totalRow[c.label] = extraSum(c.id) })
    data.push(totalRow)
    const ws = XLSX.utils.json_to_sheet(data)
    ws['!cols'] = cols.map(c => ({ wch: c.id === 'spec' ? 50 : c.id === 'itemName' || c.id === 'location' ? 30 : Math.max(10, c.label.length + 2) }))
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pricing Sheet')
    XLSX.writeFile(wb, `pricing-sheet-${(bid ? bid.gemOrderId || 'bid' : 'all-bids').replace(/[^\w-]/g, '_')}.xlsx`)
  }

  const card = dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
  const text = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const inp = `px-2 py-1.5 rounded-lg border text-xs ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const btn = `flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`
  const FIELD_LABEL = { gstPct: 'GST %', freight: 'Freight (per unit)', marginPct: 'Margin %' }

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={`text-2xl font-bold ${text}`}>Pricing Sheet</h2>
          <p className={`text-sm ${sub}`}>Products of every bid come in one table. Add landing price, GST, freight and margin.</p>
        </div>
        {bidId && (
          <div className="flex gap-2">
            {hasPerm(state, 'download') && <button onClick={exportXlsx} className={btn}><Download size={14} /> Export Excel</button>}
            {hasPerm(state, 'edit') && <button onClick={save} disabled={saving || !dirty} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {dirty ? 'Save sheet' : 'Saved'}
            </button>}
          </div>
        )}
      </div>

      {loading && <div className={`p-10 text-center ${sub}`}><Loader2 className="animate-spin inline" size={20} /></div>}

      {bidId && !loading && (
        <>
          <div className={`${card} border rounded-2xl p-4 space-y-3`}>
            <div className="flex items-center gap-2"><Calculator size={16} className="text-indigo-500" /><p className={`text-sm font-bold ${text}`}>Sheet-wide values</p>
              <span className={`text-xs ${sub}`}>Used for every product unless you type a different value in that row (highlighted).</span></div>
            <div className="flex flex-wrap gap-4 items-end">
              {(['gstPct', 'freight', 'marginPct'] as const).map(f => (
                <label key={f} className={`text-xs font-semibold ${sub}`}>{FIELD_LABEL[f]}
                  <input type="number" min="0" value={defaults[f]} onChange={e => { setDefaults(d => ({ ...d, [f]: Number(e.target.value) || 0 })); setDirty(true) }} className={`${inp} block w-28 mt-1`} />
                </label>
              ))}
              {hasPerm(state, 'edit') && <button onClick={fillFromLanding} className={btn}><RefreshCw size={13} /> Fill landing price from Landing Sheet</button>}
            </div>
            <div className={`flex flex-wrap items-end gap-3 pt-3 border-t ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
              <span className={`text-xs font-bold ${text} flex items-center gap-1`}><Wand2 size={13} /> Change in bulk</span>
              <select value={bulkField} onChange={e => setBulkField(e.target.value as typeof bulkField)} className={inp}>
                {(Object.keys(FIELD_LABEL) as (keyof typeof FIELD_LABEL)[]).map(f => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
              </select>
              <input type="number" min="0" value={bulkValue} onChange={e => setBulkValue(e.target.value)} placeholder="value" className={`${inp} w-24`} />
              {hasPerm(state, 'edit') && <button onClick={() => applyBulk('all')} className={btn}>Apply to all</button>}
              {hasPerm(state, 'edit') && <button onClick={() => applyBulk('selected')} className={btn}>Apply to selected ({selected.size})</button>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className={`absolute left-2.5 top-1/2 -translate-y-1/2 ${sub}`} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search bid no., product, specification, location..." className={`${inp} !pl-8 !py-2 w-72`} />
              {search && <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2"><X size={12} /></button>}
            </div>
            <span className={`text-xs ${sub}`}>{visible.length} of {rows.length} products</span>
            {newCol ? (
              <>
                <input autoFocus value={newCol.label} onChange={e => setNewCol({ ...newCol, label: e.target.value })} onKeyDown={e => e.key === 'Enter' && addCol()} placeholder="Column name" className={`${inp} w-44`} />
                <select value={newCol.kind} onChange={e => setNewCol({ ...newCol, kind: e.target.value as 'text' | 'number' })} className={inp}><option value="text">Text</option><option value="number">Number (adds a total)</option></select>
                <button onClick={addCol} className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white">Add</button>
                <button onClick={() => setNewCol(null)} className={btn}>Cancel</button>
              </>
            ) : hasPerm(state, 'edit') ? <button onClick={() => setNewCol({ label: '', kind: 'text' })} className={btn}><Plus size={14} /> Add column</button> : null}
            <span className={`text-xs ${sub}`}>Drag a column heading (or use the arrows that show on hover) to move it anywhere.</span>
          </div>

          <div className={`${card} border rounded-2xl overflow-hidden`}>
            {rows.length === 0 ? (
              <p className={`p-10 text-center text-sm ${sub}`}>No products found. Run the AI analysis on a bid PDF first.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className={`text-left ${sub} ${dark ? 'bg-gray-900/40' : 'bg-gray-50'}`}>
                      <th className="px-2 py-2.5 w-8"><input type="checkbox" checked={visible.length > 0 && visible.every(v => selected.has(v.i))} onChange={e => setSelected(e.target.checked ? new Set(visible.map(v => v.i)) : new Set())} /></th>
                      {cols.map((c, ci) => (
                        <th key={c.id} draggable onDragStart={() => setDragId(c.id)} onDragOver={e => e.preventDefault()} onDrop={() => { if (dragId) moveCol(dragId, c.id); setDragId(null) }}
                          className={`group px-2 py-2.5 font-semibold whitespace-nowrap cursor-grab select-none ${dragId === c.id ? 'opacity-40' : ''} ${c.custom ? (dark ? 'bg-indigo-900/30' : 'bg-indigo-50') : ''}`}>
                          <span className="inline-flex items-center gap-1">
                            <button onClick={() => shiftCol(c.id, -1)} disabled={ci === 0} className="opacity-0 group-hover:opacity-100 disabled:hidden" title="Move left"><ChevronLeft size={12} /></button>
                            <GripVertical size={11} className="opacity-40" />
                            <span onDoubleClick={() => c.custom && setColToRename(c)} title={c.custom ? 'Double-click to rename' : 'Drag to move'}>{c.label}</span>
                            <button onClick={() => shiftCol(c.id, 1)} disabled={ci === cols.length - 1} className="opacity-0 group-hover:opacity-100 disabled:hidden" title="Move right"><ChevronRight size={12} /></button>
                            {c.custom && hasPerm(state, 'edit') && <button onClick={() => setColToRemove(c)} className="opacity-0 group-hover:opacity-100 text-red-500" title="Remove column"><X size={12} /></button>}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ r, i }) => {
                      const t = lineTotals(r, defaults)
                      const cell = (c: Col) => {
                        if (c.custom) return c.kind === 'number'
                          ? <input type="number" value={r.extra?.[c.id] ?? ''} onChange={e => setExtra(i, c.id, e.target.value)} className={`${inp} w-28`} />
                          : <input value={r.extra?.[c.id] ?? ''} onChange={e => setExtra(i, c.id, e.target.value)} className={`${inp} w-40`} />
                        switch (c.id) {
                          case 'sn': return <span className={sub}>{i + 1}</span>
                          case 'bidNo': return <span className={`whitespace-nowrap ${text}`}>{bidNoOf(r) || '-'}</span>
                          case 'itemName': return <span className={`block min-w-[160px] font-semibold ${text}`}>{r.itemName || '-'}</span>
                          case 'spec': return <div className={`min-w-[240px] max-w-[320px] max-h-24 overflow-y-auto whitespace-pre-wrap ${sub}`}>{r.spec || '-'}</div>
                          case 'additional': return <input value={r.additional} onChange={e => upd(i, { additional: e.target.value })} className={`${inp} w-36`} />
                          case 'location': return <input value={r.location} onChange={e => upd(i, { location: e.target.value })} className={`${inp} w-44`} />
                          case 'qty': return <Cell dark={dark} value={r.qty} onChange={v => upd(i, { qty: v ?? 0 })} w="w-16" />
                          case 'landing': return <Cell dark={dark} value={r.landing} onChange={v => upd(i, { landing: v })} w="w-28" />
                          case 'gst': return <Cell dark={dark} value={r.gstPct} def={defaults.gstPct} onChange={v => upd(i, { gstPct: v })} w="w-16" />
                          case 'freight': return <Cell dark={dark} value={r.freight} def={defaults.freight} onChange={v => upd(i, { freight: v })} w="w-20" />
                          case 'margin': return <Cell dark={dark} value={r.marginPct} def={defaults.marginPct} onChange={v => upd(i, { marginPct: v })} w="w-16" />
                          case 'unit': return <span className={`whitespace-nowrap ${text}`}>{r.landing == null ? '-' : inr(t.unit)}</span>
                          case 'total': return <span className={`whitespace-nowrap font-bold ${text}`}>{r.landing == null ? '-' : inr(t.total)}</span>
                        }
                        return null
                      }
                      return (
                        <tr key={i} className={`border-t align-top ${dark ? 'border-gray-700' : 'border-gray-100'} ${selected.has(i) ? (dark ? 'bg-blue-900/20' : 'bg-blue-50/60') : ''}`}>
                          <td className="px-2 py-2"><input type="checkbox" checked={selected.has(i)} onChange={e => setSelected(p => { const n = new Set(p); e.target.checked ? n.add(i) : n.delete(i); return n })} /></td>
                          {cols.map(c => <td key={c.id} className="px-2 py-2">{cell(c)}</td>)}
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className={`border-t-2 ${dark ? 'border-gray-600' : 'border-gray-300'}`}>
                      <td />
                      {cols.map(c => (
                        <td key={c.id} className={`px-2 py-3 font-bold whitespace-nowrap ${c.id === 'total' ? 'text-emerald-600' : text}`}>
                          {c.id === 'itemName' ? 'Grand total (incl. GST)' : c.id === 'total' ? `\u20B9 ${inr(grand)}` : c.custom && c.kind === 'number' ? inr(extraSum(c.id)) : ''}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
          <p className={`text-xs ${sub}`}>Unit price = (landing + freight + margin% of landing) + GST%. Total = unit price x quantity.</p>
        </>
      )}
      <ConfirmModal isOpen={!!colToRemove} title="Remove column?" message={`"${colToRemove?.label || ''}" and its values in this sheet will be lost.`} confirmText="Remove" onConfirm={removeCol} onClose={() => setColToRemove(null)} />
      <PromptModal isOpen={!!colToRename} title="Rename column" label="Column name" initialValue={colToRename?.label || ''} onConfirm={renameCol} onClose={() => setColToRename(null)} />
    </div>
  )
}
