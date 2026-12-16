'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { ChevronDown, FileText, Loader2, Users, Maximize2, Minimize2, Minus, Pin, PinOff, Send, Trash2, X } from 'lucide-react'

interface Member { id: string; name: string; roleId: string; reason: 'assigned' | 'admin' }
interface Mention { id: string; name: string }
interface Msg {
  id: string; senderId: string; senderName: string; message: string; mentions: Mention[]; isPinned: boolean; createdOn: string
  documentId?: string | null; documentTitle?: string | null
}
export interface ChatDoc { id: string; title: string }

const initials = (n: string) => n.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()
const when = (d: string) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// A Gmail-style floating window for one bid: pick who it is for ("To", they get a notification), optionally pick the
// document it is about and what is wrong with it, write the message. Past messages are above, and can be pinned.
export default function BidChat({ bidId, bidLabel, docs, darkMode, meId, isAdmin, onClose }: {
  bidId: string; bidLabel: string; docs: ChatDoc[]; darkMode: boolean; meId: string; isAdmin: boolean; onClose: () => void
}) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [minimized, setMinimized] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [to, setTo] = useState<Mention[]>([])
  const [pick, setPick] = useState<{ q: string } | null>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const [docId, setDocId] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const lastSig = useRef('')

  async function load(first = false) {
    try {
      const r = await axios.get(`/api/bids/${bidId}/messages`)
      const sig = JSON.stringify([r.data.messages.map((m: Msg) => [m.id, m.isPinned]), r.data.members.length])
      if (sig !== lastSig.current) {            // only re-render when something changed (keeps the 5s refresh calm)
        lastSig.current = sig
        setMsgs(r.data.messages); setMembers(r.data.members)
        if (!first) setTimeout(() => endRef.current?.scrollIntoView({ block: 'nearest' }), 50)
      }
    } catch { if (first) toast.error('Could not load the chat') }
    finally { if (first) setLoading(false) }
  }
  useEffect(() => { lastSig.current = ''; setLoading(true); load(true); const t = setInterval(() => load(), 5000); return () => clearInterval(t) }, [bidId])
  useEffect(() => { if (!loading && !minimized) endRef.current?.scrollIntoView({ block: 'nearest' }) }, [loading, minimized])

  const candidates = useMemo(() => {
    const q = (pick?.q || '').toLowerCase()
    return members.filter(m => m.id !== meId && m.name.toLowerCase().includes(q)).slice(0, 6)
  }, [members, pick, meId])

  // Typing "@" opens the list of people in this bid; choosing one tags them (they get a notification).
  function onChange(v: string) {
    setText(v)
    const caret = boxRef.current?.selectionStart ?? v.length
    const m = v.slice(0, caret).match(/(?:^|\s)@([^@\n]{0,30})$/)
    setPick(m ? { q: m[1] } : null)
  }
  function choose(m: Member) {
    const caret = boxRef.current?.selectionStart ?? text.length
    const before = text.slice(0, caret).replace(/@([^@\n]{0,30})$/, '')
    setText(`${before}@${m.name} ${text.slice(caret)}`)
    setTo(t => t.some(x => x.id === m.id) ? t : [...t, { id: m.id, name: m.name }])
    setPick(null)
    setTimeout(() => boxRef.current?.focus(), 0)
  }

  async function send() {
    const message = text.trim()
    if (!message || sending) return
    const tagged = to.filter(t => message.includes('@' + t.name))
    setSending(true)
    try {
      await axios.post(`/api/bids/${bidId}/messages`, { message, mentions: tagged.map(t => t.id), documentId: docId || undefined })
      setText(''); setDocId(''); setTo([]); setPick(null)
      toast.success(tagged.length ? `Sent. ${tagged.map(t => t.name).join(', ')} will be notified.` : 'Sent')
      await load()
    } catch (e) {
      toast.error(axios.isAxiosError(e) && e.response?.data?.error || 'Could not send')
    } finally { setSending(false) }
  }
  async function togglePin(m: Msg) {
    try { await axios.patch(`/api/bids/${bidId}/messages/${m.id}`, { isPinned: !m.isPinned }); lastSig.current = ''; await load() }
    catch { toast.error('Could not update the pin') }
  }
  async function remove(m: Msg) {
    try { await axios.delete(`/api/bids/${bidId}/messages/${m.id}`); lastSig.current = ''; await load() }
    catch (e) { toast.error(axios.isAxiosError(e) && e.response?.data?.error || 'Could not delete') }
  }
  // Reply = put the sender in "To" and (if the message was about a document) keep the same document.
  function reply(m: Msg) {
    if (m.senderId !== meId && members.some(x => x.id === m.senderId)) {
      setTo(t => t.some(x => x.id === m.senderId) ? t : [...t, { id: m.senderId, name: m.senderName }])
      setText(v => v.includes('@' + m.senderName) ? v : `@${m.senderName} ${v}`)
      setTimeout(() => boxRef.current?.focus(), 0)
    }
    if (m.documentId && docs.some(d => d.id === m.documentId)) setDocId(m.documentId)
  }

  const pinned = msgs.filter(m => m.isPinned)
  const sub = darkMode ? 'text-gray-400' : 'text-gray-500'
  const txt = darkMode ? 'text-gray-100' : 'text-gray-800'
  const line = darkMode ? 'border-gray-700' : 'border-gray-200'
  const field = `bg-transparent outline-none text-sm ${txt}`

  return (
    <div className={`fixed bottom-0 right-4 sm:right-8 z-[60] flex flex-col rounded-t-3xl border shadow-[0_-8px_40px_rgba(6,95,70,0.25)] overflow-hidden ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-300'} ${expanded ? 'w-[min(820px,96vw)] h-[85vh]' : 'w-[min(440px,96vw)]'}`}
      style={minimized ? undefined : expanded ? undefined : { height: 'min(640px, 85vh)' }}>
      {/* Title bar */}
      <div className={`flex items-center gap-2 px-5 py-3 cursor-pointer bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] text-white`} onClick={() => minimized && setMinimized(false)}>
        <p className="text-sm font-semibold truncate flex-1">Bid Discussion <span className="font-normal opacity-70">· {bidLabel}</span></p>
        <button type="button" title="Minimize" onClick={e => { e.stopPropagation(); setMinimized(v => !v) }} className="p-1 rounded hover:bg-white/20"><Minus size={14} /></button>
        <button type="button" title={expanded ? 'Smaller' : 'Bigger'} onClick={e => { e.stopPropagation(); setExpanded(v => !v); setMinimized(false) }} className="p-1 rounded hover:bg-white/20">{expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
        <button type="button" title="Close" onClick={e => { e.stopPropagation(); onClose() }} className="p-1 rounded hover:bg-white/20"><X size={14} /></button>
      </div>

      {!minimized && (
        <>
          {/* Thread */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
            {pinned.length > 0 && (
              <div className={`rounded-xl border p-2.5 ${darkMode ? 'border-amber-700/50 bg-amber-900/15' : 'border-amber-200 bg-amber-50'}`}>
                <p className="text-[10px] font-bold uppercase tracking-wide text-amber-600 mb-1 flex items-center gap-1"><Pin size={10} /> Pinned</p>
                {pinned.map(m => <p key={m.id} className={`text-xs leading-snug mb-0.5 ${txt}`}><b>{m.senderName}:</b> {m.message}</p>)}
              </div>
            )}
            {loading && <div className="py-6 flex justify-center"><Loader2 size={18} className="animate-spin text-[var(--brand)]" /></div>}
            {!loading && msgs.length === 0 && <p className={`text-xs text-center py-8 ${sub}`}>No messages yet. Choose who it is for, pick the document if it is about one, and write below.</p>}
            {msgs.map(m => {
              const mine = m.senderId === meId
              const toMe = m.mentions.some(x => x.id === meId)
              return (
                <div key={m.id} className={`group flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold ${mine ? 'bg-[var(--brand)] text-white' : darkMode ? 'bg-gray-600 text-gray-200' : 'bg-gray-200 text-gray-700'}`}>{initials(m.senderName)}</div>
                  <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${toMe ? 'ring-2 ring-amber-400' : ''} ${mine ? 'bg-[var(--brand)] text-white' : darkMode ? 'bg-gray-700 text-gray-100' : 'bg-gray-100 text-gray-800'}`}>
                    <div className={`flex items-center gap-2 text-[10px] mb-0.5 ${mine ? 'text-white/80' : sub}`}>
                      <b>{mine ? 'You' : m.senderName}</b><span>{when(m.createdOn)}</span>{m.isPinned && <Pin size={10} />}
                    </div>
                    {m.documentTitle && (
                      <p className="text-[11px] mb-1 flex items-center gap-1 flex-wrap">
                        <FileText size={11} /> <b className="break-all">{m.documentTitle}</b>
                      </p>
                    )}
                    <p className="text-xs whitespace-pre-wrap break-words">{m.message}</p>
                    <div className={`hidden group-hover:flex gap-3 mt-1 ${mine ? 'justify-end' : ''}`}>
                      {!mine && <button type="button" onClick={() => reply(m)} className="text-[10px] opacity-80 hover:opacity-100">Reply</button>}
                      <button type="button" onClick={() => togglePin(m)} className="text-[10px] flex items-center gap-1 opacity-80 hover:opacity-100">{m.isPinned ? <><PinOff size={10} /> Unpin</> : <><Pin size={10} /> Pin</>}</button>
                      {(mine || isAdmin) && <button type="button" onClick={() => remove(m)} className="text-[10px] flex items-center gap-1 opacity-80 hover:opacity-100"><Trash2 size={10} /> Delete</button>}
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={endRef} />
          </div>

          {/* Compose: To / Document / message */}
          <div className={`border-t px-4 pt-3 pb-3 space-y-2.5 ${line} ${darkMode ? 'bg-gray-900/30' : 'bg-gray-50/70'}`}>
            {/* Document + what is wrong */}
            <div className={`rounded-xl border px-3 py-2 ${darkMode ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-200'}`}>
              <div className="relative flex items-center gap-2">
                <FileText size={14} className="text-[var(--brand)] flex-shrink-0" />
                <select value={docId} onChange={e => setDocId(e.target.value)} className={`appearance-none flex-1 min-w-0 pr-6 truncate cursor-pointer ${field} ${darkMode ? '[&>option]:bg-gray-800' : ''}`}>
                  <option value="">About a document? (optional)</option>
                  {docs.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
                <ChevronDown size={14} className={`absolute right-0 pointer-events-none ${sub}`} />
              </div>
            </div>

            {/* Message */}
            <div className="relative">
            {pick && candidates.length > 0 && (
              <div className={`absolute left-0 bottom-full mb-1 z-20 w-72 max-h-52 overflow-y-auto rounded-xl border shadow-xl ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                {candidates.map(c => (
                  <button key={c.id} type="button" onMouseDown={e => { e.preventDefault(); choose(c) }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left ${darkMode ? 'text-gray-200 hover:bg-gray-700' : 'text-gray-700 hover:bg-[var(--brand-light)]'}`}>
                    <span className="w-6 h-6 rounded-full bg-[var(--brand-light)] text-[var(--brand-dark)] text-[10px] font-bold flex items-center justify-center">{initials(c.name)}</span>
                    <span className="truncate">{c.name}</span>{c.reason === 'admin' && <span className={`ml-auto text-[10px] ${sub}`}>Admin</span>}
                  </button>
                ))}
              </div>
            )}
            <textarea ref={boxRef} rows={3} value={text} onChange={e => onChange(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !pick) { e.preventDefault(); send() } if (e.key === 'Escape') setPick(null) }}
              placeholder={docId ? 'Which part of this document is wrong / what should be fixed? Type @ to tag someone' : 'Write a message. Type @ to tag someone (Enter to send, Shift+Enter for a new line)'}
              className={`w-full px-3 py-2.5 rounded-xl border resize-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand)]/20 ${darkMode ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-200'} ${field}`} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className={`text-[11px] ${sub}`}>{(() => { const n = to.filter(t => text.includes('@' + t.name)); return n.length ? `${n.map(t => t.name).join(', ')} will be notified` : 'Type @ to tag someone and notify them' })()}</span>
              <button type="button" onClick={send} disabled={!text.trim() || sending}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-semibold shadow-md shadow-emerald-700/20 transition disabled:opacity-40 disabled:shadow-none">
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
