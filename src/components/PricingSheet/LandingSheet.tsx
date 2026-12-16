'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import * as XLSX from 'xlsx'
import toast from 'react-hot-toast'
import { Plus, Upload, Download, Trash2, Pencil, Check, X, Search, FileSpreadsheet, ExternalLink, Loader2 } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import ConfirmModal from '../UI/ConfirmModal'
import { hasPerm } from '../../utils/permissions';

interface Item { id: string; itemMfm: string | null; model: string | null; itemCode: string | null; linksForPrice: string | null; link: string | null; landingPrice: number | string | null; priceOn: number | string | null }
type Draft = { itemMfm: string; model: string; itemCode: string; linksForPrice: string; link: string; landingPrice: string; priceOn: string }
const EMPTY: Draft = { itemMfm: '', model: '', itemCode: '', linksForPrice: '', link: '', landingPrice: '', priceOn: '' }
const toDraft = (i: Item): Draft => ({ itemMfm: i.itemMfm || '', model: i.model || '', itemCode: i.itemCode || '', linksForPrice: i.linksForPrice || '', link: i.link || '', landingPrice: i.landingPrice == null ? '' : String(i.landingPrice), priceOn: i.priceOn == null ? '' : String(i.priceOn) })
const money = (v: number | string | null) => (v == null || v === '' ? '-' : Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export default function LandingSheet() {
  const { state } = useApp()
  const dark = state.darkMode
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editId, setEditId] = useState<string | null>(null)       // an item id, or 'new'
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [priceLabel, setPriceLabel] = useState('11-11')            // the date in the "Price on ..." column title
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { try { setPriceLabel(localStorage.getItem('landingPriceLabel') || '11-11') } catch { /* default */ } }, [])
  useEffect(() => { try { localStorage.setItem('landingPriceLabel', priceLabel) } catch { /* not saved */ } }, [priceLabel])

  async function load() {
    try { setItems((await axios.get('/api/landing-items')).data) }
    catch { toast.error('Could not load the landing sheet') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? items.filter(i => [i.itemMfm, i.model, i.itemCode, i.link, i.linksForPrice].some(v => (v || '').toLowerCase().includes(q))) : items
  }, [items, search])

  async function save() {
    if (!draft.itemMfm.trim() && !draft.model.trim() && !draft.itemCode.trim()) { toast.error('Enter at least Item MFM, Model or ID'); return }
    setSaving(true)
    try {
      if (editId === 'new') await axios.post('/api/landing-items', draft)
      else await axios.put(`/api/landing-items/${editId}`, draft)
      toast.success('Saved'); setEditId(null); await load()
    } catch { toast.error('Could not save') } finally { setSaving(false) }
  }

  const [itemToDelete, setItemToDelete] = useState<Item | null>(null)
  async function remove() {
    const i = itemToDelete; setItemToDelete(null)
    if (!i) return
    try { await axios.delete(`/api/landing-items/${i.id}`); setItems(p => p.filter(x => x.id !== i.id)); toast.success('Deleted') }
    catch { toast.error('Could not delete') }
  }

  // Blank import file with the exact columns (and one sample row) so it can be filled in and imported back.
  function downloadTemplate() {
    const head = ['ITEM MFM', 'MODEL', 'ID', 'LINKS FOR PRICE', 'LINK', 'Lending Price', `price on ${priceLabel}`]
    const ws = XLSX.utils.aoa_to_sheet([head, ['hp A3 Machine', 'HP LaserJet MFP M438dn with 5 years warranty', '5116877-32941201268', 'https://admin-mkp.gem.gov.in/...', 'https://mkp.gem.gov.in/a3-size-m...', 64290.47, 64900]])
    ws['!cols'] = [{ wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 36 }, { wch: 36 }, { wch: 14 }, { wch: 16 }]
    const help = XLSX.utils.aoa_to_sheet([
      ['How to import'],
      ['1. Fill one item per row on the "Landing Sheet" tab (delete the sample row).'],
      ['2. Keep the column names as they are. The "Price on ..." date in the heading can be any date.'],
      ['3. Item MFM, Model or ID: at least one is needed per row.'],
      ['4. A row whose ID (or Item MFM + Model) already exists updates that item instead of adding a duplicate.'],
      ['5. In the app, click "Import Excel / CSV" and choose this file.'],
    ])
    help['!cols'] = [{ wch: 95 }]
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Landing Sheet'); XLSX.utils.book_append_sheet(wb, help, 'Instructions')
    XLSX.writeFile(wb, 'landing-sheet-template.xlsx')
  }

  function exportXlsx() {
    const rows = items.map(i => ({ 'ITEM MFM': i.itemMfm || '', 'MODEL': i.model || '', 'ID': i.itemCode || '', 'LINKS FOR PRICE': i.linksForPrice || '', 'LINK': i.link || '', 'Lending Price': i.landingPrice ?? '', [`price on ${priceLabel}`]: i.priceOn ?? '' }))
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'ITEM MFM': '', 'MODEL': '', 'ID': '', 'LINKS FOR PRICE': '', 'LINK': '', 'Lending Price': '', [`price on ${priceLabel}`]: '' }])
    ws['!cols'] = [{ wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 36 }, { wch: 36 }, { wch: 14 }, { wch: 16 }]
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Landing Sheet')
    XLSX.writeFile(wb, 'landing-sheet.xlsx')
  }

  async function importFile(file: File) {
    setImporting(true)
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      const rows = raw.map(r => {
        const o: Record<string, unknown> = {}
        for (const [h, v] of Object.entries(r)) {
          const k = key(h)
          if (k === 'itemmfm' || k === 'mfm' || k === 'item') o.itemMfm = v
          else if (k === 'model') o.model = v
          else if (k === 'id' || k === 'itemid' || k === 'itemcode') o.itemCode = v
          else if (k === 'linksforprice') o.linksForPrice = v
          else if (k === 'link') o.link = v
          else if (k === 'landingprice' || k === 'lendingprice') o.landingPrice = v
          else if (k.startsWith('priceon')) o.priceOn = v
        }
        return o
      }).filter(o => o.itemMfm || o.model || o.itemCode)
      if (!rows.length) { toast.error('No rows found. Use the columns: ITEM MFM, MODEL, ID, LINKS FOR PRICE, LINK, Lending Price, price on ...'); return }
      const res = await axios.post('/api/landing-items', { rows })
      toast.success(`Imported: ${res.data.added} new, ${res.data.updated} updated`)
      await load()
    } catch { toast.error('Could not read that file') } finally { setImporting(false); if (fileRef.current) fileRef.current.value = '' }
  }

  const card = dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
  const text = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const inp = `w-full px-2 py-1.5 rounded-lg border text-xs ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const btn = `flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`

  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft(d => ({ ...d, [k]: e.target.value }))
  const editRow = (
    <tr className={dark ? 'bg-blue-900/20' : 'bg-blue-50'}>
      <td className="p-2"><input className={inp} value={draft.itemMfm} onChange={set('itemMfm')} placeholder="Item MFM" autoFocus /></td>
      <td className="p-2"><input className={inp} value={draft.model} onChange={set('model')} placeholder="Model" /></td>
      <td className="p-2"><input className={inp} value={draft.itemCode} onChange={set('itemCode')} placeholder="ID" /></td>
      <td className="p-2"><input className={inp} value={draft.linksForPrice} onChange={set('linksForPrice')} placeholder="Links for price" /></td>
      <td className="p-2"><input className={inp} value={draft.link} onChange={set('link')} placeholder="https://..." /></td>
      <td className="p-2"><input className={inp} type="number" min="0" value={draft.landingPrice} onChange={set('landingPrice')} /></td>
      <td className="p-2"><input className={inp} type="number" min="0" value={draft.priceOn} onChange={set('priceOn')} /></td>
      <td className="p-2 whitespace-nowrap text-right">
        <button onClick={save} disabled={saving} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Save">{saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}</button>
        <button onClick={() => setEditId(null)} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100" title="Cancel"><X size={15} /></button>
      </td>
    </tr>
  )

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={`text-2xl font-bold ${text}`}>Landing Sheet</h2>
          <p className={`text-sm ${sub}`}>Item-wise landing prices. Import from Excel / CSV or export anytime.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPerm(state, 'download') && <button onClick={downloadTemplate} className={btn}><FileSpreadsheet size={14} /> Download template</button>}
          {hasPerm(state, 'download') && <button onClick={exportXlsx} className={btn}><Download size={14} /> Export Excel</button>}
          {hasPerm(state, 'upload') && <button onClick={() => fileRef.current?.click()} disabled={importing} className={btn}>{importing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Import Excel / CSV</button>}
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => e.target.files?.[0] && importFile(e.target.files[0])} />
          {hasPerm(state, 'create') && <button onClick={() => { setDraft(EMPTY); setEditId('new') }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"><Plus size={14} /> Add item</button>}
        </div>
      </div>

      <div className={`${card} border rounded-2xl overflow-hidden`}>
        <div className={`flex flex-wrap items-center gap-3 p-3 border-b ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 ${sub}`} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search item, model, ID..." className={`${inp} !pl-8 !py-2`} />
          </div>
          <label className={`flex items-center gap-2 text-xs ${sub}`}>Price column date
            <input value={priceLabel} onChange={e => setPriceLabel(e.target.value)} className={`${inp} !w-24`} />
          </label>
          <span className={`ml-auto text-xs ${sub}`}>{shown.length} of {items.length} items</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className={`text-left ${sub} ${dark ? 'bg-gray-900/40' : 'bg-gray-50'}`}>
                {['ITEM MFM', 'MODEL', 'ID', 'LINKS FOR PRICE', 'LINK', 'Lending Price', `price on ${priceLabel}`, ''].map((h, i) => <th key={i} className={`px-3 py-2.5 font-bold whitespace-nowrap ${i === 1 ? 'bg-pink-200 text-gray-900' : i === 5 ? 'bg-green-400 text-gray-900' : i === 6 ? 'bg-yellow-300 text-gray-900' : ''}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {editId === 'new' && editRow}
              {loading ? (
                <tr><td colSpan={8} className={`p-10 text-center ${sub}`}><Loader2 className="animate-spin inline" size={18} /></td></tr>
              ) : shown.length === 0 && editId !== 'new' ? (
                <tr><td colSpan={8} className={`p-10 text-center ${sub}`}><FileSpreadsheet className="mx-auto mb-2 opacity-40" size={28} />No items yet. Click "Download template", fill it, then "Import Excel / CSV".</td></tr>
              ) : shown.map(i => editId === i.id ? <FragmentRow key={i.id}>{editRow}</FragmentRow> : (
                <tr key={i.id} className={`border-t ${dark ? 'border-gray-700 hover:bg-gray-700/30' : 'border-gray-100 hover:bg-gray-50'}`}>
                  <td className={`px-3 py-2 font-semibold ${text}`}>{i.itemMfm || '-'}</td>
                  <td className={`px-3 py-2 ${dark ? 'bg-pink-900/30' : 'bg-pink-100'} ${text}`}>{i.model || '-'}</td>
                  <td className={`px-3 py-2 ${sub}`}>{i.itemCode || '-'}</td>
                  <td className={`px-3 py-2 max-w-[220px] truncate ${sub}`} title={i.linksForPrice || ''}>{i.linksForPrice || '-'}</td>
                  <td className="px-3 py-2 max-w-[200px] truncate">{i.link ? <a href={i.link} target="_blank" rel="noreferrer" className="text-blue-500 hover:underline inline-flex items-center gap-1"><ExternalLink size={11} />{i.link}</a> : '-'}</td>
                  <td className={`px-3 py-2 text-center font-semibold bg-green-400 text-gray-900`}>{money(i.landingPrice)}</td>
                  <td className={`px-3 py-2 text-center bg-yellow-200 text-gray-900`}>{money(i.priceOn)}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-right">
                    {hasPerm(state, 'edit') && <button onClick={() => { setDraft(toDraft(i)); setEditId(i.id) }} className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50" title="Edit"><Pencil size={14} /></button>}
                    {hasPerm(state, 'delete') && <button onClick={() => setItemToDelete(i)} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50" title="Delete"><Trash2 size={14} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ConfirmModal isOpen={!!itemToDelete} title="Delete item?" message={`"${itemToDelete?.itemMfm || ''} ${itemToDelete?.model || ''}" will be removed from the Landing Sheet.`} confirmText="Delete" onConfirm={remove} onClose={() => setItemToDelete(null)} />
    </div>
  )
}

// A row that is being edited replaces the normal row; this wrapper just keeps the list keys unique.
function FragmentRow({ children }: { children: React.ReactNode }) { return <>{children}</> }
