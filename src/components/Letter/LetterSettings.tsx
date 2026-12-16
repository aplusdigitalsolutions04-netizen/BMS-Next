'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Save, Loader2, Eye, Download, FileText, Search } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { downloadFile, previewFile } from '../../utils/download'

type Mode = 'fixed' | 'bid'
interface Field { mode: Mode; value: string; sources?: string[] }
const BID_FIELDS = ['Ministry', 'Department', 'Bid Address', 'Category']
type Key = 'toName' | 'toAddress' | 'closing' | 'signatory' | 'forLine' | 'designation' | 'stampText' | 'authText'
type Settings = Record<Key, Field>
interface GenDoc { id: string; title: string; documentNumber: string | null; createdOn: string; fileName: string; filePath: string | null; uploadedBy: string | null; firmName: string | null; gemOrderId: string | null }

const FIELDS: { key: Key; label: string; hint: string; bidLabel?: string; multiline?: boolean }[] = [
  { key: 'toName', label: 'To - name', hint: 'Who the letter is addressed to', bidLabel: "Buyer's name from the bid" },
  { key: 'toAddress', label: 'To - address', hint: 'Address under the name', bidLabel: "Buyer's address from the bid", multiline: true },
  { key: 'closing', label: 'Closing line', hint: 'Shown above the signatory name (e.g. Thanks). Leave empty to hide.' },
  { key: 'signatory', label: 'Signatory name', hint: 'Name printed under the closing line', bidLabel: "Firm's contact person" },
  { key: 'forLine', label: '"For" line', hint: 'Use {firm} for the firm name. Leave empty to hide.' },
  { key: 'designation', label: 'Designation', hint: 'e.g. Proprietor, Director' },
  { key: 'stampText', label: 'Stamp text', hint: 'e.g. (Sign & Stamp)' },
  { key: 'authText', label: 'Authority text', hint: 'e.g. Authorized Signatory' },
]
const errMsg = (e: unknown, d: string) => (axios.isAxiosError(e) && e.response?.data?.error) || d

export default function LetterSettings() {
  const { state } = useApp()
  const dark = state.darkMode
  const isAdmin = (state.currentUser as { roleCode?: string; roleId?: string } | null)?.roleCode === 'ADMIN' || state.currentUser?.roleId === 'ADMIN'
  const [tab, setTab] = useState<'fields' | 'docs'>('fields')
  const [s, setS] = useState<Settings | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [docs, setDocs] = useState<GenDoc[]>([])
  const [q, setQ] = useState('')

  useEffect(() => {
    axios.get('/api/letter-settings').then(r => setS(r.data.settings)).catch(() => toast.error('Could not load the letter settings'))
    axios.get('/api/generated-documents').then(r => setDocs(r.data)).catch(() => {})
  }, [])

  const set = (k: Key, patch: Partial<Field>) => { setS(p => p ? { ...p, [k]: { ...p[k], ...patch } } : p); setDirty(true) }
  async function save() {
    if (!s) return
    setSaving(true)
    try { setS((await axios.put('/api/letter-settings', { settings: s })).data.settings); setDirty(false); toast.success('Saved - new letters will use these') }
    catch (e) { toast.error(errMsg(e, 'Could not save')) } finally { setSaving(false) }
  }

  const card = `${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} border rounded-2xl`
  const text = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const inp = `w-full px-3 py-2 rounded-lg border text-sm disabled:opacity-60 ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const url = (d: GenDoc) => d.filePath || `/uploads/${d.fileName}`
  const shown = docs.filter(d => !q.trim() || `${d.title} ${d.documentNumber || ''} ${d.gemOrderId || ''} ${d.firmName || ''}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="space-y-5">
      <div>
        <h2 className={`text-2xl font-bold ${text}`}>Bid Letter</h2>
        <p className={`text-sm ${sub}`}>Fix the fields that stay the same on every Terms &amp; Conditions letter, and see the letters already generated.</p>
      </div>

      <div className="flex gap-2">
        {([['fields', 'Fixed fields'], ['docs', `Generated letters (${docs.length})`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${tab === k ? 'bg-blue-600 text-white border-blue-600' : dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>{l}</button>
        ))}
      </div>

      {tab === 'fields' && s && (
        <div className={`${card} p-5`}>
          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <p className={`text-xs ${sub}`}>For "To" and the signatory you can choose <b>From the bid</b> (filled automatically for each bid) or <b>Fixed</b> (the same text every time).</p>
            {isAdmin && <button onClick={save} disabled={!dirty || saving} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white disabled:opacity-50">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save</button>}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {FIELDS.map(f => {
              const v = s[f.key]
              const fromBid = f.bidLabel && v.mode === 'bid'
              return (
                <div key={f.key} className={`p-4 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <p className={`text-sm font-semibold ${text}`}>{f.label}</p>
                    {f.bidLabel && (
                      <div className={`flex rounded-lg overflow-hidden border text-[11px] font-semibold ${dark ? 'border-gray-600' : 'border-gray-300'}`}>
                        {(['bid', 'fixed'] as const).map(m => (
                          <button key={m} disabled={!isAdmin} onClick={() => set(f.key, { mode: m })} className={`px-2.5 py-1 ${v.mode === m ? 'bg-blue-600 text-white' : dark ? 'text-gray-300' : 'text-gray-600'}`}>{m === 'bid' ? 'From bid' : 'Fixed'}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className={`text-[11px] mb-2 ${sub}`}>{f.hint}</p>
                  {fromBid
                    ? (f.key === 'toName' || f.key === 'toAddress') ? (
                      <div>
                        <p className={`text-[11px] mb-1.5 ${sub}`}>Take it from these bid fields (each part goes on its own line):</p>
                        <div className="flex flex-wrap gap-1.5">
                          {BID_FIELDS.map(b => {
                            const on = (v.sources || []).includes(b)
                            return (
                              <button key={b} disabled={!isAdmin} onClick={() => {
                                const cur = v.sources || []
                                const next = on ? cur.filter(x => x !== b) : [...cur, b]
                                if (next.length) set(f.key, { sources: next })
                              }} className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${on ? 'bg-blue-600 text-white border-blue-600' : dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>{b}</button>
                            )
                          })}
                        </div>
                        <p className={`text-[11px] mt-2 ${sub}`}>Order shown: {(v.sources || []).join(' → ')}</p>
                      </div>
                    ) : <p className={`text-xs italic ${sub}`}>{f.bidLabel} (used automatically)</p>
                    : f.multiline
                      ? <textarea rows={3} className={inp} disabled={!isAdmin} value={v.value} onChange={e => set(f.key, { value: e.target.value })} />
                      : <input className={inp} disabled={!isAdmin} value={v.value} onChange={e => set(f.key, { value: e.target.value })} />}
                </div>
              )
            })}
          </div>
          {!isAdmin && <p className={`text-xs mt-3 ${sub}`}>Only an Admin can change these fields.</p>}
        </div>
      )}

      {tab === 'docs' && (
        <div className={`${card} p-5`}>
          <div className="relative mb-4 max-w-sm">
            <Search size={15} className={`absolute left-3 top-1/2 -translate-y-1/2 ${sub}`} />
            <input className={`${inp} pl-9`} placeholder="Search bid no., firm, letter no." value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <table className="w-full text-sm">
            <thead><tr className={`text-left text-xs ${sub}`}><th className="py-2">Letter</th><th>Bid</th><th>Firm</th><th>Created</th><th>By</th><th /></tr></thead>
            <tbody>
              {shown.map(d => (
                <tr key={d.id} className={`border-t ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                  <td className={`py-2.5 ${text}`}><div className="flex items-center gap-2"><FileText size={15} className="text-blue-500 shrink-0" /><div><div className="font-medium">{d.title}</div><div className={`text-[11px] ${sub}`}>{d.documentNumber}</div></div></div></td>
                  <td className={sub}>{d.gemOrderId || '-'}</td>
                  <td className={sub}>{d.firmName || '-'}</td>
                  <td className={sub}>{new Date(d.createdOn).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className={sub}>{d.uploadedBy || '-'}</td>
                  <td className="text-right whitespace-nowrap">
                    <button title="Preview" onClick={() => previewFile(url(d), d.fileName).catch(e => toast.error(e instanceof Error ? e.message : 'Preview failed'))} className="p-1.5 text-blue-500 rounded-lg hover:bg-blue-50"><Eye size={15} /></button>
                    <button title="Download" onClick={() => downloadFile(url(d), d.fileName).catch(() => toast.error('Download failed'))} className="p-1.5 text-emerald-600 rounded-lg hover:bg-emerald-50"><Download size={15} /></button>
                  </td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={6} className={`py-8 text-center ${sub}`}>No letters yet. Generate one from a bid (Saved Bids &gt; Generate document).</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
