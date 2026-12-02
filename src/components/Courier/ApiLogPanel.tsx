'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { FileText, Download, Trash2, Play, Loader2, RefreshCw, CheckCircle, AlertCircle } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import ConfirmModal from '../UI/ConfirmModal'
import { errMsg, fmtDateTime } from './courierUi'

interface Call { id: number; calledAt: string; api: string; method: string; url: string; status: number | null; ok: number; ms: number | null }
interface Step { step: string; ok: boolean; detail: string }

// Every call to the India Post API is recorded. From here an Admin can run all APIs once on the UAT server and download
// the answers as a report to send to India Post for verification (passwords and tokens are never in it).
export default function ApiLogPanel() {
  const { state } = useApp()
  const { darkMode } = state
  const [calls, setCalls] = useState<Call[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [confirmRun, setConfirmRun] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const card = darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'
  const muted = darkMode ? 'text-gray-400' : 'text-stone-500'
  const textPrimary = darkMode ? 'text-white' : 'text-stone-900'
  const btn = `px-3 py-2 rounded-xl text-sm font-medium border flex items-center gap-2 disabled:opacity-50 ${darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'}`

  const load = useCallback(async () => {
    setLoading(true)
    try { setCalls((await axios.get('/api/courier/api-log?limit=30')).data.calls || []) }
    catch (err) { toast.error(errMsg(err)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async () => {
    setConfirmRun(false); setRunning(true); setSteps(null)
    try { setSteps((await axios.post('/api/courier/uat-test')).data.steps); await load() }
    catch (err) { toast.error(errMsg(err)) }
    finally { setRunning(false) }
  }

  // The download needs the login header, so it is fetched and saved from here instead of being a plain link.
  const download = async (mode: 'latest' | 'all', format: 'txt' | 'json') => {
    try {
      const r = await axios.get(`/api/courier/api-log/export?mode=${mode}&format=${format}`, { responseType: 'blob' })
      const name = /filename="([^"]+)"/.exec(String(r.headers['content-disposition'] || ''))?.[1] || `india-post-test-responses.${format}`
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a')
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch (err) { toast.error(errMsg(err)) }
  }

  const clear = async () => {
    setConfirmClear(false)
    try { await axios.delete('/api/courier/api-log'); setSteps(null); await load(); toast.success('API log cleared') }
    catch (err) { toast.error(errMsg(err)) }
  }

  return (
    <section className={`rounded-2xl border p-5 ${card}`}>
      <h2 className={`text-sm font-semibold mb-1 flex items-center gap-2 ${textPrimary}`}><FileText size={16} /> API test log (for India Post UAT verification)</h2>
      <p className={`text-xs mb-4 ${muted}`}>
        Every call to India Post is recorded with its answer. Run the UAT test once (UAT server only), then download the report and send it to India Post.
        The password and login token are never included.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => setConfirmRun(true)} disabled={running} className="px-3 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2 disabled:opacity-60">
          {running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Run all UAT API tests
        </button>
        <button onClick={() => download('latest', 'txt')} className={btn}><Download size={15} /> Report (.txt)</button>
        <button onClick={() => download('latest', 'json')} className={btn}><Download size={15} /> Report (.json)</button>
        <button onClick={() => download('all', 'txt')} className={btn}><Download size={15} /> Every call (.txt)</button>
        <button onClick={load} className={btn}><RefreshCw size={15} /> Refresh</button>
        <button onClick={() => setConfirmClear(true)} className={btn}><Trash2 size={15} /> Clear</button>
      </div>

      {running && <p className={`text-sm mb-3 ${muted}`}>Running the tests… this can take up to a minute.</p>}
      {steps && (
        <div className={`rounded-xl border divide-y mb-4 ${darkMode ? 'border-gray-700 divide-gray-700' : 'border-stone-200 divide-stone-100'}`}>
          {steps.map((s, i) => (
            <div key={i} className="flex items-start gap-2 px-3 py-2 text-sm">
              {s.ok ? <CheckCircle size={15} className="mt-0.5 text-emerald-600 shrink-0" /> : <AlertCircle size={15} className="mt-0.5 text-red-600 shrink-0" />}
              <div className="min-w-0"><p className="font-medium">{s.step}</p><p className={`text-xs break-words ${muted}`}>{s.detail}</p></div>
            </div>
          ))}
        </div>
      )}

      {loading ? <p className={`text-sm ${muted}`}>Loading…</p> : calls.length === 0 ? (
        <p className={`text-sm ${muted}`}>No calls recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={`text-left text-xs uppercase tracking-wider ${muted}`}>{['Time', 'API', 'HTTP', 'ms'].map(h => <th key={h} className="py-2 pr-4 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {calls.map(c => (
                <tr key={c.id} className={`border-t ${darkMode ? 'border-gray-800' : 'border-stone-100'}`}>
                  <td className="py-2 pr-4 whitespace-nowrap">{fmtDateTime(c.calledAt)}</td>
                  <td className="py-2 pr-4">{c.api.replace(/^\d+\.\s*/, '')}</td>
                  <td className={`py-2 pr-4 font-medium ${c.ok ? 'text-emerald-600' : 'text-red-600'}`}>{c.status ?? '-'}</td>
                  <td className={`py-2 pr-4 ${muted}`}>{c.ms ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal isOpen={confirmRun} title="Run all UAT API tests?" isDanger={false} confirmText="Run tests"
        message="This calls every India Post API once and books 2 test articles (Speed Post and Business Parcel) on the UAT server. It will not run on a production URL."
        onConfirm={run} onClose={() => setConfirmRun(false)} />
      <ConfirmModal isOpen={confirmClear} title="Clear the API log?" confirmText="Clear"
        message="All recorded India Post calls are deleted. Download the report first if you need it."
        onConfirm={clear} onClose={() => setConfirmClear(false)} />
    </section>
  )
}
