'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Loader2, RefreshCw, TrendingUp, TrendingDown, Minus, AlertTriangle, CheckCircle2, Info, Printer } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { hasPerm } from '../../utils/permissions'
import type { WeeklyReportData } from '@/lib/weeklyReport'

interface Saved { id: string; createdOn: string; createdBy: string | null; emailed: boolean; data: WeeklyReportData }
const COLORS = ['#087b59', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b', '#14b8a6']
const fmtDay = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })

// The weekly report (built by the automation job or "Generate now" in Settings > Automation): numbers, charts and a
// written analysis. Older weeks can be opened from the list.
export default function WeeklyReports() {
  const { state } = useApp()
  const dark = state.darkMode
  const [list, setList] = useState<Saved[] | null>(null)
  const [sel, setSel] = useState(0)
  const [busy, setBusy] = useState(false)

  async function load() {
    try { const r = await axios.get('/api/weekly-reports'); setList(r.data); setSel(0) } catch { setList([]) }
  }
  useEffect(() => { load() }, [])
  async function generate() {
    setBusy(true)
    try { await axios.post('/api/weekly-reports'); await load(); toast.success('Report built') }
    catch (e) { toast.error(axios.isAxiosError(e) && e.response?.data?.error || 'Could not build the report') }
    finally { setBusy(false) }
  }

  const card = `${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-2xl border p-5`
  const txt = dark ? 'text-white' : 'text-gray-900'
  const sub = dark ? 'text-gray-400' : 'text-gray-500'
  const r = list?.[sel]?.data

  const Kpi = ({ label, value, prev }: { label: string; value: number; prev?: number }) => {
    const d = prev === undefined ? null : value - prev
    return (
      <div className={`${card} !p-4`}>
        <p className={`text-[11px] font-semibold uppercase tracking-wide ${sub}`}>{label}</p>
        <p className={`text-2xl font-bold mt-1 ${txt}`}>{value}</p>
        {d !== null && (
          <p className={`text-[11px] mt-1 flex items-center gap-1 ${d > 0 ? 'text-emerald-600' : d < 0 ? 'text-red-500' : sub}`}>
            {d > 0 ? <TrendingUp size={12} /> : d < 0 ? <TrendingDown size={12} /> : <Minus size={12} />}
            {d === 0 ? 'same as last week' : `${d > 0 ? '+' : ''}${d} vs last week`}
          </p>
        )}
      </div>
    )
  }
  const icon = { good: <CheckCircle2 size={15} className="text-emerald-600" />, info: <Info size={15} className="text-sky-600" />, warn: <AlertTriangle size={15} className="text-amber-500" />, risk: <AlertTriangle size={15} className="text-red-500" /> }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2"><BarChart3 size={20} className="text-[var(--brand)]" /><h3 className={`text-lg font-bold ${txt}`}>Weekly report</h3></div>
        <div className="flex items-center gap-2 flex-wrap">
          {list && list.length > 1 && (
            <select value={sel} onChange={e => setSel(Number(e.target.value))} className={`px-3 py-2 rounded-xl border text-sm ${dark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300'}`}>
              {list.map((x, i) => <option key={x.id} value={i}>{fmtDay(x.data.period.from)} to {fmtDay(x.data.period.to)}</option>)}
            </select>
          )}
          {r && <button onClick={() => window.print()} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-700'}`}><Printer size={14} /> Print</button>}
          {hasPerm(state, 'reports:generate-weekly') && <button onClick={generate} disabled={busy} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--brand)] text-white text-sm font-semibold disabled:opacity-60">{busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Generate now</button>}
        </div>
      </div>

      {list === null && <div className="py-8 flex justify-center"><Loader2 className="animate-spin text-[var(--brand)]" /></div>}
      {list && list.length === 0 && (
        <div className={`${card} text-sm ${sub}`}>No weekly report yet. {hasPerm(state, 'reports:generate-weekly') ? 'Press "Generate now", or switch on the weekly report in Settings > Automation so it is built automatically.' : 'An Admin can generate one.'}</div>
      )}

      {r && list && (
        <>
          <p className={`text-xs ${sub}`}>Period {fmtDay(r.period.from)} to {fmtDay(r.period.to)} · built {new Date(list[sel].createdOn).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} by {list[sel].createdBy || 'system'}{list[sel].emailed ? ' · also emailed' : ''}</p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi label="New bids" value={r.kpis.newBids} prev={r.prev.newBids} />
            <Kpi label="Documents added" value={r.kpis.documents} prev={r.prev.documents} />
            <Kpi label="Chat messages" value={r.kpis.messages} prev={r.prev.messages} />
            <Kpi label="Closing in 7 days" value={r.kpis.closing} />
            <Kpi label="Open bids" value={r.kpis.openBids} />
            <Kpi label="Awarded" value={r.kpis.awarded} />
            <Kpi label="Waiting approval" value={r.kpis.pendingApprovals} />
            <Kpi label="Expiring / expired docs" value={r.kpis.expiring + r.kpis.expired} />
          </div>

          <div className={card}>
            <p className={`font-semibold text-sm mb-3 ${txt}`}>Analysis</p>
            <ul className="space-y-2">{r.analysis.map((a, i) => <li key={i} className={`flex items-start gap-2 text-sm ${txt}`}><span className="mt-0.5">{icon[a.level]}</span>{a.text}</li>)}</ul>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={card}>
              <p className={`font-semibold text-sm mb-3 ${txt}`}>Activity per day</p>
              <div style={{ height: 240 }}>
                <ResponsiveContainer>
                  <LineChart data={r.daily.map(d => ({ ...d, day: fmtDay(d.date) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#374151' : '#e5e7eb'} />
                    <XAxis dataKey="day" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Legend />
                    <Line type="monotone" dataKey="bids" name="New bids" stroke={COLORS[0]} strokeWidth={2} />
                    <Line type="monotone" dataKey="documents" name="Documents" stroke={COLORS[1]} strokeWidth={2} />
                    <Line type="monotone" dataKey="messages" name="Chat" stroke={COLORS[2]} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className={card}>
              <p className={`font-semibold text-sm mb-3 ${txt}`}>Bids by status</p>
              <div style={{ height: 240 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={r.byStatus} dataKey="count" nameKey="label" outerRadius={85} label={(e: { count: number }) => String(e.count)}>
                      {r.byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip /><Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className={card}>
              <p className={`font-semibold text-sm mb-3 ${txt}`}>Open bids per person</p>
              {r.workload.length === 0 ? <p className={`text-sm ${sub}`}>No open bids.</p> : (
                <div style={{ height: 240 }}>
                  <ResponsiveContainer>
                    <BarChart data={r.workload} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#374151' : '#e5e7eb'} />
                      <XAxis type="number" allowDecimals={false} fontSize={11} /><YAxis type="category" dataKey="name" width={90} fontSize={11} /><Tooltip />
                      <Bar dataKey="open" name="Open bids" fill={COLORS[0]} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className={card}>
              <p className={`font-semibold text-sm mb-3 ${txt}`}>Closing in the next 7 days</p>
              {r.closing.length === 0 ? <p className={`text-sm ${sub}`}>None.</p> : (
                <div className="space-y-1.5">
                  {r.closing.map((c, i) => (
                    <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-xl border text-xs ${dark ? 'border-gray-700' : 'border-gray-100'}`}>
                      <span className={`font-mono font-semibold flex-1 truncate ${txt}`}>{c.label}</span>
                      <span className={sub}>{c.assignedTo}</span>
                      {c.missingDocs > 0 ? <span className="text-red-600 font-semibold">{c.missingDocs} doc missing</span> : <span className="text-emerald-600 font-semibold">docs ok</span>}
                      <span className={sub}>{fmtDay(c.endsAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
