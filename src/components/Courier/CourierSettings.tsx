'use client'

import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { KeyRound, PackageCheck, MapPin, Save, PlugZap, Loader2, CheckCircle, AlertCircle, Eye, EyeOff, Lock } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { logAudit } from '../../utils/auditLogger'
import { INDIAPOST_FIELDS, type CourierField } from '../../../lib/courierFields'
import { errMsg } from './courierUi'
import ApiLogPanel from './ApiLogPanel'

type FormValue = { value?: string; fromEnv?: boolean; isSet?: boolean }
const GROUP_ICON: Record<string, React.ReactNode> = {
  Account: <KeyRound size={16} />, Booking: <PackageCheck size={16} />, 'Speed Post contract (SPP)': <PackageCheck size={16} />,
  'Business Parcel contract (IPP)': <PackageCheck size={16} />, 'Sender (pickup / return address)': <MapPin size={16} />,
}

// India Post login, booking ids and sender address. The password is saved encrypted and never shown again;
// leave it blank to keep the saved one. Admin only.
export default function CourierSettings() {
  const { state, dispatch } = useApp()
  const { darkMode, currentUser } = state
  const [form, setForm] = useState<Record<string, string>>({})
  const [meta, setMeta] = useState<Record<string, FormValue>>({})
  const [missing, setMissing] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showSecret, setShowSecret] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  const isAdmin = currentUser?.roleId === 'ADMIN'
  const card = darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'
  const muted = darkMode ? 'text-gray-400' : 'text-stone-500'
  const textPrimary = darkMode ? 'text-white' : 'text-stone-900'
  const inputCls = `w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition focus:ring-2 focus:ring-amber-400/40 ${
    darkMode ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-stone-200 text-stone-900 placeholder-stone-400'}`

  const load = async () => {
    setLoading(true)
    try {
      const r = await axios.get('/api/courier/settings')
      const values: Record<string, string> = {}
      for (const f of INDIAPOST_FIELDS) values[f.key] = f.secret ? '' : r.data.values?.[f.key]?.value || ''
      setForm(values); setMeta(r.data.values || {}); setMissing(r.data.missing || []); setDirty(false)
    } catch (err) { toast.error(errMsg(err)) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (isAdmin) load(); else setLoading(false) }, [isAdmin])

  const sections = useMemo(() => {
    const map = new Map<string, CourierField[]>()
    for (const f of INDIAPOST_FIELDS) { if (!map.has(f.group)) map.set(f.group, []); map.get(f.group)!.push(f) }
    return [...map.entries()]
  }, [])

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) => { setDirty(true); setTestResult(null); setForm(p => ({ ...p, [key]: e.target.value })) }

  const save = async () => {
    setSaving(true)
    try {
      const r = await axios.put('/api/courier/settings', { values: form })
      toast.success('India Post settings saved')
      logAudit({ userId: currentUser.id, userName: currentUser.fullName, action: 'Update', module: 'Courier', details: 'India Post courier settings were saved (no secret values are logged)' }, dispatch)
      setMissing(r.data.missing || [])
      await load()
    } catch (err) { toast.error(errMsg(err)) }
    finally { setSaving(false) }
  }

  const test = async () => {
    setTesting(true); setTestResult(null)
    try { setTestResult((await axios.post('/api/courier/settings/test')).data) }
    catch (err) { setTestResult({ ok: false, message: errMsg(err) }) }
    finally { setTesting(false) }
  }

  if (!isAdmin) {
    return (
      <div className={`rounded-2xl border p-8 text-center ${card}`}>
        <Lock size={28} className={`mx-auto mb-3 ${muted}`} />
        <p className={`font-semibold ${textPrimary}`}>Admins only</p>
        <p className={`text-sm mt-1 ${muted}`}>The courier account login is kept private. Ask an Admin to change these settings.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl font-semibold ${textPrimary}`}>Courier settings</h1>
          <p className={`text-sm mt-1 ${muted}`}>India Post account, booking ids and the sender address used on every shipment.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={test} disabled={testing || saving || dirty} title={dirty ? 'Save first, then test' : 'Try to log in with the saved details'}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border flex items-center gap-2 disabled:opacity-50 ${darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'}`}>
            {testing ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />} Test connection
          </button>
          <button onClick={save} disabled={saving || !dirty} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save changes
          </button>
        </div>
      </div>

      {testResult && (
        <p className={`text-sm rounded-xl border p-3 flex items-start gap-2 ${testResult.ok
          ? (darkMode ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700')
          : (darkMode ? 'bg-red-500/10 border-red-500/30 text-red-300' : 'bg-red-50 border-red-200 text-red-700')}`}>
          {testResult.ok ? <CheckCircle size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />} {testResult.message}
        </p>
      )}

      {!loading && (
        <div className={`rounded-xl border p-3 text-sm flex items-start gap-2 ${missing.length === 0
          ? (darkMode ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700')
          : (darkMode ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800')}`}>
          {missing.length === 0 ? <CheckCircle size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
          {missing.length === 0 ? 'Everything needed to book shipments is filled in.' : `Still needed to book shipments: ${missing.join(', ')}.`}
        </div>
      )}

      {loading ? <p className={`text-sm ${muted}`}>Loading…</p> : sections.map(([group, fields]) => (
        <section key={group} className={`rounded-2xl border p-5 ${card}`}>
          <h2 className={`text-sm font-semibold mb-4 flex items-center gap-2 ${textPrimary}`}>{GROUP_ICON[group]} {group}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {fields.map(f => (
              <div key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
                <label className={`block text-xs font-medium mb-1 ${muted}`}>{f.label}{f.required ? ' *' : ''}</label>
                {f.secret ? (
                  <div className="relative">
                    <input type={showSecret ? 'text' : 'password'} className={`${inputCls} pr-10`} value={form[f.key] || ''} onChange={set(f.key)} autoComplete="new-password"
                      placeholder={meta[f.key]?.isSet ? 'Saved. Leave blank to keep it' : 'Enter password'} />
                    <button type="button" onClick={() => setShowSecret(v => !v)} className={`absolute right-3 top-1/2 -translate-y-1/2 ${muted}`} aria-label="Show or hide password">
                      {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                ) : (
                  <input className={inputCls} value={form[f.key] || ''} onChange={set(f.key)} placeholder={f.kind === 'url' ? 'https://…' : ''}
                    inputMode={f.kind === 'number' || f.kind === 'pincode' || f.kind === 'mobile' ? 'numeric' : undefined} />
                )}
                {meta[f.key]?.fromEnv && <p className={`text-[11px] mt-1 ${muted}`}>Using the value from the server's environment file.</p>}
                {f.hint && <p className={`text-[11px] mt-1 ${muted}`}>{f.hint}</p>}
              </div>
            ))}
          </div>
        </section>
      ))}

      <ApiLogPanel />
    </div>
  )
}
