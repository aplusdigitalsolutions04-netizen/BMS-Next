'use client'
import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { X, Loader2, Search, Check, FolderOpen, FileText } from 'lucide-react'
import type { CommonDoc } from './CommonDocuments'

// Inside a bid: tick the common documents this bid needs; each one is copied into the bid (and into the bid's Drive folder).
export default function CommonPickerModal({ bidId, bidLabel, existingTitles, darkMode, onClose, onDone }: {
  bidId: string; bidLabel: string; existingTitles: string[]; darkMode: boolean; onClose: () => void; onDone: () => void
}) {
  const [docs, setDocs] = useState<CommonDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const have = new Set(existingTitles.map(t => t.trim().toLowerCase()))

  useEffect(() => {
    axios.get('/api/common-documents').then(r => setDocs(r.data)).catch(() => toast.error('Could not load common documents')).finally(() => setLoading(false))
  }, [])

  const list = docs.filter(d => { const t = q.trim().toLowerCase(); return !t || d.title.toLowerCase().includes(t) || d.fileName.toLowerCase().includes(t) })
  const free = list.filter(d => !have.has(d.title.trim().toLowerCase()))
  const allOn = free.length > 0 && free.every(d => sel.includes(d.id))
  const toggle = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  async function add() {
    if (!sel.length) { toast.error('Tick at least one document'); return }
    setBusy(true)
    try {
      const r = await axios.post(`/api/bids/${bidId}/common-documents`, { ids: sel })
      const { added, skipped, failed, notOnDrive } = r.data as { added: string[]; skipped: string[]; failed: string[]; notOnDrive: number }
      if (added.length) toast.success(`${added.length} document${added.length > 1 ? 's' : ''} added to this bid`)
      if (skipped.length) toast(`Already in this bid: ${skipped.join(', ')}`)
      if (failed.length) toast.error(`Could not add: ${failed.join(', ')}`)
      if (notOnDrive) toast.error(`${notOnDrive} file(s) saved on the server only, not in Google Drive. Connect Drive in Settings.`)
      onDone()
    } catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed') } finally { setBusy(false) }
  }

  const dark = darkMode
  const line = dark ? 'border-gray-700' : 'border-gray-200'
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={() => !busy && onClose()}>
      <div className={`w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden ${dark ? 'bg-gray-900 text-white' : 'bg-white text-gray-900'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 py-4 text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)]">
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center"><FolderOpen size={18} /></span>
          <div className="min-w-0 flex-1"><h3 className="font-bold leading-tight">Add from Common Documents</h3><p className="text-xs text-white/75 truncate">to {bidLabel}</p></div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto">
          <p className={`text-xs ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Tick the documents this bid needs. Each one is copied into this bid, so changing or deleting it later affects only this bid.</p>
          {loading ? <div className="py-10 flex justify-center"><Loader2 className="animate-spin" /></div> : docs.length === 0 ? (
            <p className="text-sm text-center py-8 opacity-70">No common documents yet. Upload them in Bid Submission Files &gt; Common Documents.</p>
          ) : (
            <div className={`rounded-xl border ${line}`}>
              <div className={`flex items-center gap-2 px-3 py-2 border-b ${line}`}>
                <Search size={14} className="opacity-50" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search..." className="flex-1 bg-transparent text-sm outline-none" />
                <button type="button" onClick={() => setSel(allOn ? sel.filter(id => !free.some(d => d.id === id)) : Array.from(new Set([...sel, ...free.map(d => d.id)])))} className="text-xs font-semibold text-[var(--brand)] whitespace-nowrap">{allOn ? 'Clear all' : 'Select all'}</button>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {list.length === 0 && <p className="text-xs text-center py-4 opacity-60">Nothing matches.</p>}
                {list.map(d => {
                  const off = have.has(d.title.trim().toLowerCase()); const on = sel.includes(d.id)
                  return (
                    <button type="button" key={d.id} disabled={off} onClick={() => toggle(d.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-sm disabled:opacity-50 disabled:cursor-not-allowed ${on ? (dark ? 'bg-emerald-900/30' : 'bg-emerald-50') : dark ? 'hover:bg-gray-700/50' : 'hover:bg-gray-50'}`}>
                      <span className={`w-4 h-4 flex-shrink-0 rounded border flex items-center justify-center ${on ? 'bg-[var(--brand)] border-[var(--brand)] text-white' : dark ? 'border-gray-500' : 'border-gray-300'}`}>{on && <Check size={11} />}</span>
                      <FileText size={15} className="text-emerald-500 flex-shrink-0" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.title}</span><span className="block truncate text-xs opacity-60">{d.fileName}</span></span>
                      {off && <span className="text-[10px] opacity-70 whitespace-nowrap">already in this bid</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} disabled={busy} className={`px-5 py-2.5 rounded-xl text-sm font-medium border ${line}`}>Cancel</button>
            <button onClick={add} disabled={busy || !sel.length} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] disabled:opacity-50">
              {busy && <Loader2 size={15} className="animate-spin" />}{sel.length ? `Add ${sel.length} to this bid` : 'Add to this bid'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
