'use client'
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { X, ArrowUp, ArrowDown, Trash2, Plus, CheckCircle2, Loader2, Send, Users, Check } from 'lucide-react'
import { useApp } from '../../store/AppContext'

interface Member { id: string; userId: string; userName: string; position: number; status: 'waiting' | 'active' | 'done'; startedOn: string | null; doneOn: string | null; note: string | null }

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'

// The bid's team in working order. One person is "Active" (the current assignee); when they finish they pass the bid to the
// next person (or to any other waiting person). Managers edit the team; app notifications only, no email.
export default function BidTeamModal({ bidId, bidLabel, canManage, onClose, onChanged }: {
  bidId: string; bidLabel: string; canManage: boolean; onClose: () => void; onChanged: () => void
}) {
  const { state } = useApp()
  const { darkMode } = state
  const me = state.currentUser
  const isAdmin = me?.roleId === 'ADMIN'
  const [team, setTeam] = useState<Member[]>([])
  const [draft, setDraft] = useState<string[] | null>(null)   // user ids while editing
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [next, setNext] = useState('')
  const [adding, setAdding] = useState('')

  const load = useCallback(async () => {
    try { setTeam((await axios.get(`/api/bids/${bidId}/team`)).data.team) } catch { toast.error('Could not load the team') } finally { setLoading(false) }
  }, [bidId])
  useEffect(() => { load() }, [load])

  const users = state.users.filter(u => u.isActive !== false)
  const nameOf = (id: string) => { const u = users.find(x => x.id === id); return u ? (u.fullName || u.username) : (team.find(t => t.userId === id)?.userName || id) }
  const active = team.find(t => t.status === 'active')
  const waiting = team.filter(t => t.status === 'waiting')
  const canPass = !!active && (active.userId === me?.id || isAdmin)

  async function save() {
    if (!draft) return
    setBusy(true)
    try { setTeam((await axios.put(`/api/bids/${bidId}/team`, { userIds: draft })).data.team); setDraft(null); onChanged(); toast.success('Team saved') }
    catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed to save') : 'Failed to save') } finally { setBusy(false) }
  }
  async function pass() {
    setBusy(true)
    try {
      const r = await axios.post(`/api/bids/${bidId}/team/handoff`, { note, toUserId: next || undefined })
      setTeam(r.data.team); setNote(''); setNext(''); onChanged()
      toast.success(r.data.finished ? 'Done. The whole team has finished.' : 'Passed on')
    } catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed') } finally { setBusy(false) }
  }
  const move = (i: number, d: number) => setDraft(p => { if (!p) return p; const a = [...p]; const j = i + d; if (j < 0 || j >= a.length) return p; [a[i], a[j]] = [a[j], a[i]]; return a })

  const dark = darkMode
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const rowBase = dark ? 'bg-gray-800/60 border-gray-700' : 'bg-white border-emerald-100'
  const field = `w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 ${dark ? 'bg-gray-800 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-900'}`
  const iconBtn = `p-1.5 rounded-lg transition disabled:opacity-25 disabled:cursor-not-allowed ${dark ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-600 hover:bg-emerald-50'}`
  const primary = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] shadow-md hover:shadow-lg transition disabled:opacity-50'
  const secondary = `px-5 py-2.5 rounded-xl text-sm font-medium border transition ${dark ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`

  const avatar = (name: string, status: Member['status'] | 'edit', i: number) => (
    <span className={`relative flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ${
      status === 'active' ? 'bg-gradient-to-br from-[var(--brand-dark)] to-[var(--brand)] text-white ring-4 ring-emerald-200/70'
      : status === 'done' ? 'bg-emerald-100 text-emerald-700' : dark ? 'bg-gray-700 text-gray-200' : 'bg-stone-100 text-stone-600'}`}>
      {status === 'done' ? <Check size={16} /> : initials(name)}
      <span className={`absolute -top-1 -left-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center border ${dark ? 'bg-gray-900 border-gray-600 text-gray-300' : 'bg-white border-gray-200 text-gray-500'}`}>{i + 1}</span>
    </span>
  )
  const statusChip = (s: Member['status']) => s === 'active'
    ? <span className="text-[10px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">Working now</span>
    : s === 'done' ? <span className="text-[10px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">Done</span>
    : <span className="text-[10px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">Waiting</span>

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={onClose}>
      <div className={`w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl ${dark ? 'bg-gray-900 text-white' : 'bg-[#f6fbf8] text-gray-900'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 py-4 text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] flex-shrink-0">
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center"><Users size={18} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold leading-tight">Bid Team</h3>
            <p className="text-xs text-white/75 truncate">{bidLabel}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {loading ? <div className="py-10 flex justify-center"><Loader2 className="animate-spin" /></div> : draft ? (
            <>
              <p className={`text-xs leading-relaxed ${sub}`}>Add people in the order they will work. The first person gets the bid now; the others wait until it is passed to them.</p>
              <div className="space-y-2">
                {draft.map((id, i) => (
                  <div key={id} className={`flex items-center gap-3 pl-3 pr-2 py-2 rounded-xl border shadow-sm ${rowBase}`}>
                    {avatar(nameOf(id), 'edit', i)}
                    <span className="flex-1 text-sm font-medium truncate">{nameOf(id)}</span>
                    <button onClick={() => move(i, -1)} disabled={i === 0} className={iconBtn} title="Move up"><ArrowUp size={15} /></button>
                    <button onClick={() => move(i, 1)} disabled={i === draft.length - 1} className={iconBtn} title="Move down"><ArrowDown size={15} /></button>
                    <button onClick={() => setDraft(draft.filter(x => x !== id))} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50" title="Remove"><Trash2 size={15} /></button>
                  </div>
                ))}
                {draft.length === 0 && <div className={`text-sm text-center py-5 rounded-xl border border-dashed ${dark ? 'border-gray-700' : 'border-emerald-200'} ${sub}`}>No one added yet.</div>}
              </div>
              <div className="flex gap-2">
                <select value={adding} onChange={e => setAdding(e.target.value)} className={field}>
                  <option value="">Add a person...</option>
                  {users.filter(u => !draft.includes(u.id)).map(u => <option key={u.id} value={u.id}>{u.fullName || u.username}</option>)}
                </select>
                <button disabled={!adding} onClick={() => { setDraft([...draft, adding]); setAdding('') }}
                  className="px-3.5 rounded-xl text-white bg-[var(--brand)] disabled:opacity-40 hover:opacity-90 transition" title="Add"><Plus size={18} /></button>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button onClick={() => setDraft(null)} className={secondary}>Cancel</button>
                <button onClick={save} disabled={busy} className={primary}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}{busy ? 'Saving...' : 'Save team'}</button>
              </div>
            </>
          ) : (
            <>
              {team.length === 0 ? (
                <div className={`text-sm text-center py-6 rounded-xl border border-dashed ${dark ? 'border-gray-700' : 'border-emerald-200'} ${sub}`}>
                  No team yet. {canManage ? 'Create one to pass the bid from person to person.' : 'Ask a manager to create one.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {team.map((t, i) => (
                    <div key={t.id} className={`flex items-start gap-3 px-3 py-2.5 rounded-xl border shadow-sm ${t.status === 'active' ? (dark ? 'bg-emerald-900/20 border-emerald-500/60' : 'bg-emerald-50 border-emerald-300') : rowBase}`}>
                      {avatar(t.userName, t.status, i)}
                      <div className="flex-1 min-w-0 pt-0.5">
                        <p className="text-sm font-semibold truncate">{t.userName}</p>
                        {t.status === 'done' && (t.doneOn || t.note) && (
                          <p className={`text-xs mt-0.5 ${sub}`}>{t.doneOn ? `Finished ${new Date(t.doneOn).toLocaleString()}` : ''}{t.note ? ` - "${t.note}"` : ''}</p>
                        )}
                      </div>
                      {statusChip(t.status)}
                    </div>
                  ))}
                </div>
              )}
              {team.length > 0 && !active && <p className="text-sm text-emerald-600 flex items-center gap-1.5 font-medium"><CheckCircle2 size={16} /> Everyone has finished their part.</p>}
              {canPass && (
                <div className={`rounded-xl border p-3.5 space-y-2.5 ${dark ? 'bg-gray-800/60 border-gray-700' : 'bg-white border-emerald-200'}`}>
                  <p className="text-sm font-semibold">{active!.userId === me?.id ? 'My part is done' : `${active!.userName}'s part is done`}</p>
                  <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Note for the next person (optional)" className={`${field} resize-none`} />
                  {waiting.length > 0 && (
                    <select value={next} onChange={e => setNext(e.target.value)} className={field}>
                      <option value="">Pass to next: {waiting[0].userName}</option>
                      {waiting.slice(1).map(w => <option key={w.userId} value={w.userId}>Pass to {w.userName} instead</option>)}
                    </select>
                  )}
                  <button onClick={pass} disabled={busy} className={`${primary} w-full`}>
                    {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {waiting.length ? 'Done - pass on' : 'Done - finish the team'}
                  </button>
                </div>
              )}
              {canManage && (
                <button onClick={() => setDraft(team.map(t => t.userId))}
                  className={`w-full px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${dark ? 'border-emerald-600 text-emerald-300 hover:bg-emerald-900/20' : 'border-[var(--brand)] text-[var(--brand)] hover:bg-emerald-50'}`}>
                  {team.length ? 'Edit team / order' : 'Create team'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
