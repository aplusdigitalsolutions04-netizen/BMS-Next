'use client'
import { useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { X, Loader2, Share2, ArrowRightLeft } from 'lucide-react'
import BidPicker from './BidPicker'
import type { SavedBid } from './types'

// mode "share": tick every bid that should have this file (un-tick to take it out of a bid).
// mode "move": pick the one bid this document should go to.
export default function BidDocShareModal({ mode, docId, docTitle, currentBidId, bids, darkMode, onClose, onDone }: {
  mode: 'share' | 'move'; docId: string; docTitle: string; currentBidId: string; bids: SavedBid[]; darkMode: boolean; onClose: () => void; onDone: () => void
}) {
  const [sel, setSel] = useState<string[]>(mode === 'share' ? [currentBidId] : [])
  const [loading, setLoading] = useState(mode === 'share')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (mode !== 'share') return
    axios.get(`/api/documents/${docId}/share`).then(r => setSel(Array.from(new Set([currentBidId, ...(r.data.bids || []).map((b: { bidId: string }) => b.bidId)]))))
      .catch(() => toast.error('Could not load where this file is used')).finally(() => setLoading(false))
  }, [mode, docId, currentBidId])

  async function save() {
    setBusy(true)
    try {
      if (mode === 'share') {
        const r = await axios.post(`/api/documents/${docId}/share`, { bidIds: sel })
        const { added, removed } = r.data
        toast.success(added || removed ? [added ? `Added to ${added} bid${added > 1 ? 's' : ''}` : '', removed ? `removed from ${removed}` : ''].filter(Boolean).join(', ') : 'No changes')
      } else {
        if (!sel[0]) { toast.error('Choose a bid'); setBusy(false); return }
        await axios.post(`/api/documents/${docId}/move`, { bidId: sel[0] })
        toast.success('Document moved')
      }
      onDone()
    } catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed') } finally { setBusy(false) }
  }

  const dark = darkMode
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={() => !busy && onClose()}>
      <div className={`w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden ${dark ? 'bg-gray-900 text-white' : 'bg-white text-gray-900'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 py-4 text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)]">
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">{mode === 'share' ? <Share2 size={18} /> : <ArrowRightLeft size={18} />}</span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold leading-tight">{mode === 'share' ? 'Use in other bids' : 'Move to another bid'}</h3>
            <p className="text-xs text-white/75 truncate">{docTitle}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <p className={`text-xs leading-relaxed ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
            {mode === 'share'
              ? 'Tick the bids that should have this file. It is stored once and shows in every ticked bid. Un-tick a bid to take it out of that bid only.'
              : 'The document leaves this bid and shows in the bid you choose. Nothing is uploaded again.'}
          </p>
          {loading ? <div className="py-8 flex justify-center"><Loader2 className="animate-spin" /></div> : (
            <BidPicker bids={bids} selected={sel} onChange={setSel} single={mode === 'move'} disabledIds={[currentBidId]} darkMode={dark} />
          )}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} disabled={busy} className={`px-5 py-2.5 rounded-xl text-sm font-medium border ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-200 text-gray-600'}`}>Cancel</button>
            <button onClick={save} disabled={busy || loading} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] disabled:opacity-50">
              {busy && <Loader2 size={15} className="animate-spin" />}{mode === 'share' ? 'Save' : 'Move'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
