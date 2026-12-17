'use client'

import React, { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Zap, Save, Plus, X, Mail, HardDrive, FileWarning, Lock, BarChart3, BellRing, Loader2 } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { useAutomationSettings, setAutomationCache } from '../../hooks/useAutomationSettings'
import type { AutomationSettings as Cfg, Offset } from '@/lib/automationSettings'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full transition flex-shrink-0 disabled:opacity-50 ${on ? 'bg-[var(--brand)]' : 'bg-gray-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  )
}

function Row({ dark, dis, icon, title, desc, on, onChange, children }: { dark: boolean; dis: boolean; icon: React.ReactNode; title: string; desc: string; on: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  const card = `${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-2xl border p-5`
  return (
    <div className={card}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 text-[var(--brand)]">{icon}</div>
        <div className="flex-1 min-w-0">
          <p className={`font-semibold text-sm ${dark ? 'text-white' : 'text-gray-900'}`}>{title}</p>
          <p className={`text-xs mt-0.5 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>{desc}</p>
        </div>
        <Switch on={on} onChange={onChange} disabled={dis} />
      </div>
      {on && children && <div className={`mt-4 pt-4 border-t space-y-3 ${dark ? 'border-gray-700' : 'border-gray-100'}`}>{children}</div>}
    </div>
  )
}
function Line({ dark, label, children }: { dark: boolean; label: string; children: React.ReactNode }) {
  return <div className="flex items-center gap-3 flex-wrap"><span className={`text-xs ${dark ? 'text-gray-400' : 'text-gray-500'} min-w-[220px]`}>{label}</span>{children}</div>
}

// Admin: switch each automatic job on/off and choose its numbers. Nothing here is fixed in code.
export default function AutomationSettings() {
  const { state } = useApp()
  const dark = state.darkMode
  const isAdmin = state.currentUser?.roleId === 'ADMIN'
  const loaded = useAutomationSettings()
  const [s, setS] = useState<Cfg | null>(null)
  const [saving, setSaving] = useState(false)
  const [newVal, setNewVal] = useState('1')
  const [newUnit, setNewUnit] = useState<'days' | 'hours'>('days')
  useEffect(() => { if (loaded && !s) setS(loaded) }, [loaded, s])
  if (!s) return <div className="py-6 flex justify-center"><Loader2 className="animate-spin text-[var(--brand)]" /></div>

  const set = (patch: Partial<Cfg>) => setS({ ...s, ...patch })
  const card = `${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-2xl border p-5`
  const txt = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const input = `w-20 px-3 py-1.5 rounded-lg border text-sm ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`
  const dis = !isAdmin

  async function save() {
    setSaving(true)
    try {
      const r = await axios.put('/api/automation-settings', s)
      setS(r.data); setAutomationCache(r.data); toast.success('Automation settings saved')
    } catch (e) { toast.error(axios.isAxiosError(e) && e.response?.data?.error || 'Could not save') }
    finally { setSaving(false) }
  }
  function addOffset() {
    const value = Math.floor(Number(newVal))
    const max = newUnit === 'days' ? 60 : 720
    if (!(value >= 1 && value <= max)) return toast.error(`Enter 1 to ${max} ${newUnit}`)
    if (s!.deadline.offsets.some(o => o.value === value && o.unit === newUnit)) return toast.error('Already added')
    const offsets = [...s!.deadline.offsets, { value, unit: newUnit } as Offset].sort((a, b) => (b.unit === 'days' ? b.value * 24 : b.value) - (a.unit === 'days' ? a.value * 24 : a.value))
    set({ deadline: { ...s!.deadline, offsets } })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2"><Zap size={18} className="text-[var(--brand)]" /><h3 className={`font-bold ${txt}`}>Automation</h3></div>
        {isAdmin
          ? <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-semibold disabled:opacity-60"><Save size={15} />{saving ? 'Saving...' : 'Save automation settings'}</button>
          : <span className={`text-xs ${sub}`}>Only an Admin can change this.</span>}
      </div>
      <p className={`text-xs ${sub}`}>The scheduled jobs (cron) only do what is switched on here. Remember to press Save.</p>

      <Row dark={dark} dis={dis} icon={<BellRing size={18} />} title="Bid deadline reminders" desc="Notify (and email) the people on a bid before it closes. Add as many reminders as you want."
        on={s.deadline.enabled} onChange={v => set({ deadline: { ...s.deadline, enabled: v } })}>
        <div className="flex flex-wrap gap-2">
          {s.deadline.offsets.length === 0 && <span className={`text-xs ${sub}`}>No reminder yet. Add one below.</span>}
          {s.deadline.offsets.map(o => (
            <span key={`${o.value}${o.unit}`} className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[var(--brand-light)] text-[var(--brand-dark)] text-xs font-semibold">
              {o.value} {o.unit === 'days' ? (o.value === 1 ? 'day' : 'days') : (o.value === 1 ? 'hour' : 'hours')} before
              {!dis && <button type="button" onClick={() => set({ deadline: { ...s.deadline, offsets: s.deadline.offsets.filter(x => x !== o) } })}><X size={12} /></button>}
            </span>
          ))}
        </div>
        {!dis && (
          <div className="flex items-center gap-2 flex-wrap">
            <input type="number" min={1} value={newVal} onChange={e => setNewVal(e.target.value)} className={input} />
            <select value={newUnit} onChange={e => setNewUnit(e.target.value as 'days' | 'hours')} className={`${input} w-28`}><option value="days">days</option><option value="hours">hours</option></select>
            <button type="button" onClick={addOffset} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold text-[var(--brand-dark)] border-[var(--brand)]"><Plus size={13} /> Add reminder</button>
          </div>
        )}
        <p className={`text-[11px] ${sub}`}>Hour-based reminders need the cron to run often (for example every hour).</p>
      </Row>

      <Row dark={dark} dis={dis} icon={<Mail size={18} />} title="Email when someone is tagged in a bid chat" desc="Off = the tagged person only gets the in-app notification, no email."
        on={s.chatEmail} onChange={v => set({ chatEmail: v })} />

      <Row dark={dark} dis={dis} icon={<HardDrive size={18} />} title="Google Drive auto-sync" desc="On = the scheduled job copies files that exist only on this server into Google Drive (when Drive is connected). Off = only when you press Migrate."
        on={s.driveAutoSync} onChange={v => set({ driveAutoSync: v })} />

      <Row dark={dark} dis={dis} icon={<FileWarning size={18} />} title="Missing document alert" desc="Warn the people on a bid when compulsory documents are still not uploaded and the bid is about to close."
        on={s.missingAlert.enabled} onChange={v => set({ missingAlert: { ...s.missingAlert, enabled: v } })}>
        <Line dark={dark} label="Start warning this many days before the bid closes">
          <input type="number" min={1} max={60} value={s.missingAlert.daysBefore} disabled={dis} onChange={e => set({ missingAlert: { ...s.missingAlert, daysBefore: Number(e.target.value) } })} className={input} /><span className={`text-xs ${sub}`}>days</span>
        </Line>
      </Row>

      <Row dark={dark} dis={dis} icon={<Lock size={18} />} title="Stop document uploads before the bid ends" desc="Bid Submission Files become view-only: nobody can upload, generate, edit or delete documents of that bid."
        on={s.uploadLock.enabled} onChange={v => set({ uploadLock: { ...s.uploadLock, enabled: v } })}>
        <Line dark={dark} label="Lock this many days before the bid ends">
          <input type="number" min={1} max={60} value={s.uploadLock.daysBefore} disabled={dis} onChange={e => set({ uploadLock: { ...s.uploadLock, daysBefore: Number(e.target.value) } })} className={input} /><span className={`text-xs ${sub}`}>days</span>
        </Line>
        <Line dark={dark} label="Admins are not locked">
          <Switch on={s.uploadLock.adminExempt} disabled={dis} onChange={v => set({ uploadLock: { ...s.uploadLock, adminExempt: v } })} />
        </Line>
        <p className="text-xs opacity-70 px-1">To let a particular user keep working after the lock, tick &quot;Edit Locked Bids&quot; for them on the Users page.</p>
      </Row>

      <Row dark={dark} dis={dis} icon={<BarChart3 size={18} />} title="Weekly report" desc="Builds a report with charts and analysis every week. It is always available under Reports. Email is optional."
        on={s.weekly.enabled} onChange={v => set({ weekly: { ...s.weekly, enabled: v } })}>
        <Line dark={dark} label="Build it every">
          <select value={s.weekly.day} disabled={dis} onChange={e => set({ weekly: { ...s.weekly, day: Number(e.target.value) } })} className={`${input} w-36`}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
        </Line>
        <Line dark={dark} label="Also send it by email (to Admins and Managers)">
          <Switch on={s.weekly.email} disabled={dis} onChange={v => set({ weekly: { ...s.weekly, email: v } })} />
        </Line>
      </Row>
    </div>
  )
}
