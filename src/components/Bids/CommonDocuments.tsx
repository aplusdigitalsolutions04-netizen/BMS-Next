'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Search, UploadCloud, Loader2, FileText, Eye, Download, Trash2, Pencil, X, Check, FolderOpen } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { hasPerm } from '../../utils/permissions'
import { downloadFile, previewFile, canPreview } from '../../utils/download'
import { expandZips } from '../../utils/zipExtract'
import { notifyDriveWarning } from '../../utils/driveWarning'
import { useUploadSettings } from '../../hooks/useUploadSettings'
import ConfirmModal from '../UI/ConfirmModal'
import DriveBadge from '../UI/DriveBadge'

export interface CommonDoc { id: string; title: string; fileName: string; filePath: string; fileSize: number | null; fileType: string | null; uploadedBy: string | null; createdOn: string; onDrive?: boolean | null }

const size = (b: number | null) => !b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`

// Bid Submission Files > Common Documents: documents that many bids need (company registration, GST, ...). Upload them once
// here; inside a bid, "Add from Common Documents" puts a copy in that bid (and in that bid's Drive folder).
export default function CommonDocuments() {
  const { state } = useApp()
  const dark = state.darkMode
  const uploadSettings = useUploadSettings()
  const [docs, setDocs] = useState<CommonDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [toDelete, setToDelete] = useState<CommonDoc | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try { setDocs((await axios.get('/api/common-documents')).data) } catch { toast.error('Could not load common documents') } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  async function addFiles(list: FileList | null) {
    const picked = Array.from(list || [])
    if (!picked.length) return
    const incoming = await expandZips(picked)   // a ZIP is opened: each file inside becomes its own common document
    const max = uploadSettings.maxFileMb * 1024 * 1024
    const ok: File[] = []
    for (const f of incoming) { if (f.size > max) toast.error(`"${f.name}" is larger than ${uploadSettings.maxFileMb} MB`); else ok.push(f) }
    setFiles(prev => [...prev, ...ok.filter(f => !prev.some(p => p.name === f.name && p.size === f.size))])
  }

  async function upload() {
    if (!files.length) { toast.error('Please select at least one file'); return }
    if (files.length === 1 && !title.trim()) { toast.error('Please enter a document title'); return }
    setBusy(true)
    let done = 0; const failed: string[] = []; let lastErr = ''
    for (const f of files) {
      try {
        const fd = new FormData()
        fd.append('title', files.length === 1 ? title.trim() : f.name.replace(/\.[^.]+$/, ''))
        fd.append('uploadedBy', state.currentUser?.fullName || 'system')
        fd.append('file', f)
        const r = await axios.post('/api/common-documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        notifyDriveWarning(r.data)
        done++
      } catch (e) { failed.push(f.name); lastErr = axios.isAxiosError(e) ? (e.response?.data?.error || e.message) : '' }
    }
    setBusy(false)
    if (done) { toast.success(`${done} common document${done > 1 ? 's' : ''} added`); await load() }
    if (failed.length) { toast.error(`Failed: ${failed.join(', ')}${lastErr ? ` (${lastErr})` : ''}`); setFiles(files.filter(f => failed.includes(f.name))); return }
    setFiles([]); setTitle(''); setShowUpload(false)
  }

  async function rename() {
    if (!renaming || !renaming.title.trim()) return
    try { await axios.patch(`/api/common-documents/${renaming.id}`, { title: renaming.title.trim() }); setRenaming(null); await load() }
    catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed') }
  }
  async function remove() {
    if (!toDelete) return
    try { await axios.delete(`/api/common-documents/${toDelete.id}`); toast.success('Removed from Common Documents (copies in bids are not affected)'); setToDelete(null); await load() }
    catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed'); setToDelete(null) }
  }

  const shown = docs.filter(d => { const t = q.trim().toLowerCase(); return !t || d.title.toLowerCase().includes(t) || d.fileName.toLowerCase().includes(t) })
  const card = dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
  const txt = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const ib = `p-2 rounded-xl transition ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-white hover:bg-emerald-50 text-gray-600 border border-gray-200'}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <p className={`text-sm ${sub}`}>Documents that many bids need. Upload once here, then add them to any bid with a tick - each bid gets its own copy.</p>
        {hasPerm(state, 'upload') && (
          <button onClick={() => { setFiles([]); setTitle(''); setShowUpload(true) }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-lg shadow-emerald-500/20">
            <UploadCloud size={15} /> Upload Common Document
          </button>
        )}
      </div>

      {docs.length > 0 && (
        <div className="relative max-w-md">
          <Search size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${sub}`} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search common documents..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm outline-none ${dark ? 'bg-gray-800 border-gray-700 text-gray-100 placeholder-gray-500' : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400'}`} />
        </div>
      )}

      {loading ? <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-emerald-500" /></div>
        : docs.length === 0 ? (
          <div className={`rounded-2xl border-2 border-dashed p-12 text-center ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
            <FolderOpen size={40} className={`mx-auto mb-3 ${dark ? 'text-gray-600' : 'text-gray-300'}`} />
            <p className={`font-medium ${txt}`}>No common documents yet</p>
            <p className={`text-xs mt-1 ${sub}`}>Upload the documents that are the same in every bid (registration, GST, certificates...).</p>
          </div>
        ) : shown.length === 0 ? <p className={`text-sm text-center py-10 ${sub}`}>No common documents match &quot;{q}&quot;.</p> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shown.map(d => (
              <div key={d.id} className={`flex items-center gap-3 p-4 rounded-xl border ${card}`}>
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0"><FileText size={18} /></div>
                <div className="min-w-0 flex-1">
                  {renaming?.id === d.id ? (
                    <div className="flex items-center gap-1">
                      <input autoFocus value={renaming.title} onChange={e => setRenaming({ id: d.id, title: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setRenaming(null) }}
                        className={`flex-1 min-w-0 px-2 py-1 rounded-lg border text-sm ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300'}`} />
                      <button onClick={rename} className="p-1 text-emerald-600"><Check size={15} /></button>
                      <button onClick={() => setRenaming(null)} className="p-1 text-gray-400"><X size={15} /></button>
                    </div>
                  ) : <p className={`text-sm font-semibold truncate ${txt}`}>{d.title}</p>}
                  <p className={`text-xs truncate ${sub}`}>{d.fileName}{d.fileSize ? ` · ${size(d.fileSize)}` : ''}</p>
                  <p className={`text-[11px] ${sub}`}>{d.uploadedBy ? `by ${d.uploadedBy} · ` : ''}{new Date(d.createdOn).toLocaleDateString('en-IN')}</p>
                  {d.onDrive === false && <DriveBadge onDrive={false} />}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {hasPerm(state, 'view') && <button title="Preview" disabled={!canPreview(d.fileName)} onClick={() => previewFile(d.filePath, d.fileName).catch(e => toast.error(e instanceof Error ? e.message : 'Preview failed'))} className={`${ib} disabled:opacity-40`}><Eye size={15} /></button>}
                  {hasPerm(state, 'download') && <button title="Download" onClick={() => downloadFile(d.filePath, d.fileName).catch(() => toast.error('Download failed'))} className={ib}><Download size={15} /></button>}
                  {hasPerm(state, 'edit') && <button title="Rename" onClick={() => setRenaming({ id: d.id, title: d.title })} className={ib}><Pencil size={15} /></button>}
                  {hasPerm(state, 'delete') && <button title="Remove from Common Documents" onClick={() => setToDelete(d)} className={`${ib} text-red-500`}><Trash2 size={15} /></button>}
                </div>
              </div>
            ))}
          </div>
        )}

      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => !busy && setShowUpload(false)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className={`relative w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl ${dark ? 'bg-gray-800 text-white' : 'bg-white text-gray-900'}`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h3 className="font-bold">Upload Common Document</h3><button onClick={() => !busy && setShowUpload(false)}><X size={17} /></button></div>
            <div>
              <label className={`block text-xs font-medium mb-1.5 ${sub}`}>Document Title {files.length > 1 ? '(not needed - each file keeps its own name)' : '*'}</label>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. GST Certificate" className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${dark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`} />
            </div>
            <div onClick={() => fileRef.current?.click()} onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer ${drag || files.length ? 'border-emerald-400' : dark ? 'border-gray-600' : 'border-gray-300 bg-gray-50'}`}>
              <input ref={fileRef} type="file" multiple className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
              <UploadCloud size={26} className={`mx-auto mb-2 ${sub}`} />
              <p className="text-sm font-medium">Choose files or drop them here</p>
              <p className={`text-xs mt-1 ${sub}`}>A ZIP is opened and its files are added one by one - up to {uploadSettings.maxFileMb} MB each</p>
            </div>
            {files.length > 0 && (
              <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${dark ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
                    <FileText size={14} className="text-emerald-500" /><span className="truncate flex-1 font-medium">{f.name}</span><span className={sub}>{size(f.size)}</span>
                    <button onClick={() => setFiles(p => p.filter((_, j) => j !== i))}><X size={13} /></button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-3">
              <button onClick={() => !busy && setShowUpload(false)} disabled={busy} className={`flex-1 py-2.5 rounded-xl border text-sm font-semibold ${dark ? 'border-gray-600' : 'border-gray-300'}`}>Cancel</button>
              <button onClick={upload} disabled={busy} className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold">
                {busy ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}{busy ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal isOpen={!!toDelete} onClose={() => setToDelete(null)} onConfirm={remove} title="Remove Common Document"
        message={`"${toDelete?.title}" will be removed from Common Documents. Copies already added to bids stay in those bids. Continue?`} />
    </div>
  )
}
