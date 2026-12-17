'use client'
import { useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { X, Loader2, ArrowRightLeft } from 'lucide-react'
import BidPicker from './BidPicker'
import type { SavedBid } from './types'

// Pick the one bid this document should go to. The same file moves; nothing is uploaded again.
export default function BidDocMoveModal({ docId, docTitle, currentBidId, bids, darkMode, onClose, onDone }: {
  docId: string; docTitle: string; currentBidId: string; bids: SavedBid[]; darkMode: boolean; onClose: () => void; onDone: () => void
}) {
  const [sel, setSel] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!sel[0]) { toast.error('Choose a bid'); return }
    setBusy(true)
    try {
      await axios.post(`/api/documents/${docId}/move`, { bidId: sel[0] })
      toast.success('Document moved')
      onDone()
    } catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Failed') : 'Failed') } finally { setBusy(false) }
  }

  const dark = darkMode
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={() => !busy && onClose()}>
      <div className={`w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden ${dark ? 'bg-gray-900 text-white' : 'bg-white text-gray-900'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 py-4 text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)]">
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center"><ArrowRightLeft size={18} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold leading-tight">Move to another bid</h3>
            <p className="text-xs text-white/75 truncate">{docTitle}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <p className={`text-xs leading-relaxed ${dark ? 'text-gray-400' : 'text-gray-500'}`}>The document leaves this bid and shows in the bid you choose. Nothing is uploaded again.</p>
          <BidPicker bids={bids} selected={sel} onChange={setSel} single disabledIds={[currentBidId]} darkMode={dark} />
          <div className="flex justify-end gap-2">
            <button onClick={onClose} disabled={busy} className={`px-5 py-2.5 rounded-xl text-sm font-medium border ${dark ? 'border-gray-600 text-gray-300' : 'border-gray-200 text-gray-600'}`}>Cancel</button>
            <button onClick={save} disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[var(--brand-dark)] to-[var(--brand)] disabled:opacity-50">
              {busy && <Loader2 size={15} className="animate-spin" />}Move
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
