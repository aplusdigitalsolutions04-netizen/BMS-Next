'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, Save, Check, X, Loader2 } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import ConfirmModal from '../UI/ConfirmModal'
import PromptModal from '../UI/PromptModal'

interface StatusRow { code: string; value: string; needsReason: boolean; stage: 'BEFORE' | 'AFTER' | 'BOTH' }
const STAGES = [['BEFORE', 'Before complete'], ['AFTER', 'After complete'], ['BOTH', 'Both']] as const
interface Reason { id: string; reason: string; statusCodes: string[]; isActive: boolean }
const errMsg = (e: unknown, d: string) => (axios.isAxiosError(e) && e.response?.data?.error) || d

export default function ReasonMaster() {
  const { state } = useApp()
  const dark = state.darkMode
  const isAdmin = (state.currentUser as { roleCode?: string; roleId?: string } | null)?.roleCode === 'ADMIN' || state.currentUser?.roleId === 'ADMIN'
  const [statuses, setStatuses] = useState<StatusRow[]>([])
  const [reasons, setReasons] = useState<Reason[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [edit, setEdit] = useState<{ id: string | null; reason: string; statusCodes: string[]; isActive: boolean } | null>(null)

  async function load() {
    try {
      setStatuses((await axios.get('/api/bid-status/settings')).data.statuses)
      setReasons((await axios.get('/api/bid-reasons')).data)
    } catch { toast.error('Could not load the Reason Master') }
  }
  useEffect(() => { load() }, [])

  const setFlag = (code: string, patch: Partial<StatusRow>) => { setStatuses(p => p.map(s => s.code === code ? { ...s, ...patch } : s)); setDirty(true) }
  const [newSt, setNewSt] = useState<{ value: string; stage: StatusRow['stage']; needsReason: boolean } | null>(null)
  async function addStatus() {
    if (!newSt?.value.trim()) { toast.error('Enter the status name'); return }
    try { setStatuses((await axios.post('/api/bid-status/statuses', newSt)).data.statuses); setNewSt(null); toast.success('Status added - it is in the dropdown now') }
    catch (e) { toast.error(errMsg(e, 'Could not add')) }
  }
  const [renameTarget, setRenameTarget] = useState<StatusRow | null>(null)
  const [statusToDelete, setStatusToDelete] = useState<StatusRow | null>(null)
  const [reasonToDelete, setReasonToDelete] = useState<Reason | null>(null)
  async function renameStatus(v: string) {
    const s = renameTarget; setRenameTarget(null)
    if (!s || v === s.value) return
    try { setStatuses((await axios.put(`/api/bid-status/statuses/${s.code}`, { value: v })).data.statuses) } catch (e) { toast.error(errMsg(e, 'Could not rename')) }
  }
  async function deleteStatus() {
    const s = statusToDelete; setStatusToDelete(null)
    if (!s) return
    try { setStatuses((await axios.delete(`/api/bid-status/statuses/${s.code}`)).data.statuses); toast.success('Deleted') } catch (e) { toast.error(errMsg(e, 'Could not delete')) }
  }
  async function saveSettings() {
    setSaving(true)
    try { await axios.put('/api/bid-status/settings', { settings: statuses }); setDirty(false); toast.success('Status settings saved') }
    catch (e) { toast.error(errMsg(e, 'Could not save')) } finally { setSaving(false) }
  }

  async function saveReason() {
    if (!edit) return
    if (!edit.reason.trim()) { toast.error('Enter the reason'); return }
    try {
      if (edit.id) await axios.put(`/api/bid-reasons/${edit.id}`, edit)
      else await axios.post('/api/bid-reasons', edit)
      toast.success('Saved'); setEdit(null); load()
    } catch (e) { toast.error(errMsg(e, 'Could not save')) }
  }
  async function removeReason() {
    const r = reasonToDelete; setReasonToDelete(null)
    if (!r) return
    try { await axios.delete(`/api/bid-reasons/${r.id}`); load() } catch { toast.error('Could not delete') }
  }

  const card = `${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} border rounded-2xl`
  const text = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const inp = `w-full px-3 py-2 rounded-lg border text-sm ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const nameOf = (c: string) => statuses.find(s => s.code === c)?.value || c

  return (
    <div className="space-y-6 pb-16">
      <div>
        <h2 className={`text-2xl font-bold ${text}`}>Status &amp; Reason Master</h2>
        <p className={`text-sm ${sub}`}>Add bid statuses, choose when each is used, and the reasons asked for statuses like Lost or Cancelled.</p>
      </div>

      <div className={`${card} p-5`}>
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <div><p className={`font-bold ${text}`}>Statuses</p>
            <p className={`text-xs ${sub}`}>&quot;Before complete&quot; statuses are used while the bid is being prepared; &quot;After complete&quot; ones once the bid is marked complete. &quot;Reason required&quot;: a reason must be picked before saving.</p></div>
          <div className="flex gap-2">
            <button onClick={() => setNewSt({ value: '', stage: 'AFTER', needsReason: false })} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-blue-500 text-blue-600"><Plus size={14} /> Add status</button>
            {isAdmin && <button onClick={saveSettings} disabled={!dirty || saving} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white disabled:opacity-50">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save settings</button>}
          </div>
        </div>
        {newSt && (
          <div className={`mb-4 p-4 rounded-xl border flex flex-wrap items-end gap-3 ${dark ? 'border-blue-800 bg-blue-900/10' : 'border-blue-200 bg-blue-50/50'}`}>
            <label className={`text-xs font-semibold ${sub}`}>Status name<input autoFocus className={`${inp} mt-1 w-64`} value={newSt.value} onChange={e => setNewSt({ ...newSt, value: e.target.value })} onKeyDown={e => e.key === 'Enter' && addStatus()} placeholder="e.g. Under review" /></label>
            <label className={`text-xs font-semibold ${sub}`}>Used<select className={`${inp} mt-1`} value={newSt.stage} onChange={e => setNewSt({ ...newSt, stage: e.target.value as StatusRow['stage'] })}>{STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className={`flex items-center gap-2 text-xs ${sub} pb-2`}><input type="checkbox" checked={newSt.needsReason} onChange={e => setNewSt({ ...newSt, needsReason: e.target.checked })} /> Reason required</label>
            <button onClick={addStatus} className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white">Add</button>
            <button onClick={() => setNewSt(null)} className={`px-3 py-2 rounded-lg text-xs font-semibold border ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>Cancel</button>
          </div>
        )}
        <table className="w-full text-sm">
          <thead><tr className={`text-left text-xs ${sub}`}><th className="py-2">Status</th><th className="py-2">Used</th><th className="py-2 text-center">Reason required</th><th /></tr></thead>
          <tbody>
            {statuses.map(s => (
              <tr key={s.code} className={`border-t ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                <td className={`py-2.5 font-medium ${text}`}>{s.value}</td>
                <td className="py-2.5"><select value={s.stage} disabled={!isAdmin} onChange={e => setFlag(s.code, { stage: e.target.value as StatusRow['stage'] })} className={`${inp} !w-auto !py-1.5`}>{STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
                <td className="py-2.5 text-center"><input type="checkbox" checked={s.needsReason} disabled={!isAdmin} onChange={e => setFlag(s.code, { needsReason: e.target.checked })} className="w-4 h-4" /></td>
                <td className="py-2.5 text-right whitespace-nowrap">
                  <button onClick={() => setRenameTarget(s)} className="p-1.5 text-blue-500 rounded-lg hover:bg-blue-50" title="Rename"><Pencil size={14} /></button>
                  <button onClick={() => setStatusToDelete(s)} className="p-1.5 text-red-500 rounded-lg hover:bg-red-50" title="Delete"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isAdmin && <p className={`text-xs mt-2 ${sub}`}>Only an Admin can change the settings (stage and reason required).</p>}
      </div>

      <div className={`${card} p-5`}>
        <div className="flex items-center justify-between mb-3">
          <p className={`font-bold ${text}`}>Reasons</p>
          <button onClick={() => setEdit({ id: null, reason: '', statusCodes: [], isActive: true })} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"><Plus size={14} /> Add reason</button>
        </div>
        {edit && (
          <div className={`mb-4 p-4 rounded-xl border space-y-3 ${dark ? 'border-blue-800 bg-blue-900/10' : 'border-blue-200 bg-blue-50/50'}`}>
            <input className={inp} placeholder="Reason, e.g. Technically disqualified" value={edit.reason} onChange={e => setEdit({ ...edit, reason: e.target.value })} autoFocus />
            <div>
              <p className={`text-xs font-semibold mb-1.5 ${sub}`}>Use this reason for these statuses</p>
              <div className="flex flex-wrap gap-2">
                {statuses.map(s => {
                  const on = edit.statusCodes.includes(s.code)
                  return <button key={s.code} type="button" onClick={() => setEdit({ ...edit, statusCodes: on ? edit.statusCodes.filter(c => c !== s.code) : [...edit.statusCodes, s.code] })}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}>{s.value}</button>
                })}
              </div>
              <p className={`text-[11px] mt-1 ${sub}`}>Leave all unselected to offer it for every status.</p>
            </div>
            <label className={`flex items-center gap-2 text-xs ${sub}`}><input type="checkbox" checked={edit.isActive} onChange={e => setEdit({ ...edit, isActive: e.target.checked })} /> Active</label>
            <div className="flex gap-2">
              <button onClick={saveReason} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white"><Check size={13} /> Save</button>
              <button onClick={() => setEdit(null)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}`}><X size={13} /> Cancel</button>
            </div>
          </div>
        )}
        <table className="w-full text-sm">
          <thead><tr className={`text-left text-xs ${sub}`}><th className="py-2">Reason</th><th className="py-2">Used for</th><th className="py-2">Active</th><th /></tr></thead>
          <tbody>
            {reasons.map(r => (
              <tr key={r.id} className={`border-t ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                <td className={`py-2.5 font-medium ${text}`}>{r.reason}</td>
                <td className="py-2.5"><div className="flex flex-wrap gap-1">{r.statusCodes.length ? r.statusCodes.map(c => <span key={c} className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-700">{nameOf(c)}</span>) : <span className={`text-xs ${sub}`}>All statuses</span>}</div></td>
                <td className="py-2.5">{r.isActive ? <span className="text-emerald-600 text-xs font-semibold">Active</span> : <span className={`text-xs ${sub}`}>Inactive</span>}</td>
                <td className="py-2.5 text-right whitespace-nowrap">
                  <button onClick={() => setEdit({ id: r.id, reason: r.reason, statusCodes: r.statusCodes, isActive: r.isActive })} className="p-1.5 text-blue-500 rounded-lg hover:bg-blue-50"><Pencil size={14} /></button>
                  <button onClick={() => setReasonToDelete(r)} className="p-1.5 text-red-500 rounded-lg hover:bg-red-50"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
            {reasons.length === 0 && <tr><td colSpan={4} className={`py-8 text-center ${sub}`}>No reasons yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <PromptModal isOpen={!!renameTarget} title="Rename status" label="Status name" initialValue={renameTarget?.value || ''} onConfirm={renameStatus} onClose={() => setRenameTarget(null)} />
      <ConfirmModal isOpen={!!statusToDelete} title="Delete status?" message={`"${statusToDelete?.value || ''}" will be removed from the dropdowns. A status that bids still use cannot be deleted.`} confirmText="Delete" onConfirm={deleteStatus} onClose={() => setStatusToDelete(null)} />
      <ConfirmModal isOpen={!!reasonToDelete} title="Delete reason?" message={`"${reasonToDelete?.reason || ''}" will be removed. Past bid history keeps its text.`} confirmText="Delete" onConfirm={removeReason} onClose={() => setReasonToDelete(null)} />
    </div>
  )
}
