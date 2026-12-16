'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { UploadCloud, Save } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { useUploadSettings, setUploadSettingsCache } from '../../hooks/useUploadSettings'

// Admin-only card: how big a file can be, and how many files can go in one upload.
export default function UploadLimits() {
  const { state } = useApp()
  const dark = state.darkMode
  const isAdmin = state.currentUser?.roleId === 'ADMIN' || (state.currentUser as { roleCode?: string } | null)?.roleCode === 'ADMIN'
  const cur = useUploadSettings()
  const [mb, setMb] = useState(String(cur.maxFileMb))
  const [n, setN] = useState(String(cur.maxFilesPerUpload))
  const [saving, setSaving] = useState(false)
  useEffect(() => { setMb(String(cur.maxFileMb)); setN(String(cur.maxFilesPerUpload)) }, [cur.maxFileMb, cur.maxFilesPerUpload])

  async function save() {
    setSaving(true)
    try {
      const r = await axios.put('/api/app-settings', { maxFileMb: Number(mb), maxFilesPerUpload: Number(n) })
      setUploadSettingsCache(r.data)
      toast.success('Upload limits saved')
    } catch (e) {
      toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Could not save')
    } finally { setSaving(false) }
  }

  const input = `w-28 px-3 py-2 rounded-lg border text-sm ${dark ? 'bg-gray-800 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  return (
    <div className={`${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-2xl border p-5`}>
      <div className="flex items-center gap-2 mb-1">
        <UploadCloud size={18} className="text-blue-500" />
        <h3 className={`font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>Document upload limits</h3>
      </div>
      <p className={`text-xs mb-4 ${sub}`}>Applies to Documents and Bid Submission Files (single, multiple and ZIP uploads).</p>
      <div className="flex flex-wrap gap-6 items-end">
        <div>
          <label className={`block text-xs font-semibold mb-1 ${sub}`}>Max size per file (MB)</label>
          <input type="number" min={1} max={200} value={mb} onChange={e => setMb(e.target.value)} disabled={!isAdmin} className={input} />
          <p className={`text-[11px] mt-1 ${sub}`}>1 to 200 MB</p>
        </div>
        <div>
          <label className={`block text-xs font-semibold mb-1 ${sub}`}>Max files in one upload</label>
          <input type="number" min={1} max={100} value={n} onChange={e => setN(e.target.value)} disabled={!isAdmin} className={input} />
          <p className={`text-[11px] mt-1 ${sub}`}>1 to 100 files</p>
        </div>
        {isAdmin
          ? <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-60"><Save size={15} />{saving ? 'Saving...' : 'Save limits'}</button>
          : <span className={`text-xs ${sub}`}>Only an Admin can change this.</span>}
      </div>
    </div>
  )
}
