'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { useRouter } from 'next/navigation'
import { CalendarClock, MessagesSquare, ShieldCheck, AlertTriangle } from 'lucide-react'

interface Task { closing: { id: string; label: string; endsAt: string; missingDocs: number }[]; chatUnread: number; approvals: number }

// "What needs me today": my bids closing within 7 days (with missing compulsory documents), unread chat tags and
// documents waiting for my approval. Shows nothing when there is nothing to do.
export default function TodayPanel({ darkMode }: { darkMode: boolean }) {
  const router = useRouter()
  const [t, setT] = useState<Task | null>(null)
  useEffect(() => {
    const load = () => axios.get('/api/my-tasks').then(r => setT(r.data)).catch(() => {})
    load()
    const i = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => clearInterval(i)
  }, [])
  if (!t || (t.closing.length === 0 && !t.chatUnread && !t.approvals)) return null

  const card = darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
  const sub = darkMode ? 'text-gray-400' : 'text-gray-500'
  const txt = darkMode ? 'text-gray-100' : 'text-gray-800'
  const left = (d: string) => {
    const h = (new Date(d).getTime() - Date.now()) / 3_600_000
    return h < 24 ? `${Math.max(1, Math.round(h))} h left` : `${Math.ceil(h / 24)} days left`
  }
  return (
    <div className={`rounded-2xl border p-4 ${card}`}>
      <p className={`text-sm font-bold mb-3 ${txt}`}>Needs your attention today</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {t.chatUnread > 0 && (
          <button onClick={() => router.push('/bid-docs')} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold">
            <MessagesSquare size={14} /> {t.chatUnread} unread chat message{t.chatUnread > 1 ? 's' : ''}
          </button>
        )}
        {t.approvals > 0 && (
          <button onClick={() => router.push('/approvals')} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700 text-xs font-semibold">
            <ShieldCheck size={14} /> {t.approvals} document{t.approvals > 1 ? 's' : ''} waiting for approval
          </button>
        )}
      </div>
      {t.closing.length > 0 && (
        <div className="space-y-1.5">
          {t.closing.map(b => (
            <button key={b.id} onClick={() => router.push(`/bid-docs?bid=${b.id}`)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left border transition hover:shadow-sm ${darkMode ? 'border-gray-700 hover:bg-gray-700/40' : 'border-gray-100 hover:bg-gray-50'}`}>
              <CalendarClock size={15} className="text-[var(--brand)] flex-shrink-0" />
              <span className={`text-xs font-mono font-semibold flex-1 truncate ${txt}`}>{b.label}</span>
              {b.missingDocs > 0 && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600"><AlertTriangle size={12} /> {b.missingDocs} doc missing</span>}
              <span className={`text-[11px] font-semibold ${sub}`}>{left(b.endsAt)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
