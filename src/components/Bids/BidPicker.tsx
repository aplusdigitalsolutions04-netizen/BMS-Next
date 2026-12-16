'use client'
import { useState } from 'react'
import { Search, Check } from 'lucide-react'
import type { SavedBid } from './types'

// A searchable list of bids to tick (or, with single, to pick one). Used to share a file across bids and to move a file.
export default function BidPicker({ bids, selected, onChange, single = false, disabledIds = [], darkMode }: {
  bids: SavedBid[]; selected: string[]; onChange: (ids: string[]) => void; single?: boolean; disabledIds?: string[]; darkMode: boolean
}) {
  const [q, setQ] = useState('')
  const list = bids.filter(b => {
    const t = q.trim().toLowerCase()
    return !t || b.title.toLowerCase().includes(t) || (b.gemOrderId || '').toLowerCase().includes(t) || (b.department || '').toLowerCase().includes(t)
  })
  const free = list.filter(b => !disabledIds.includes(b.id))
  const allOn = free.length > 0 && free.every(b => selected.includes(b.id))
  const toggle = (id: string) => onChange(single ? [id] : selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id])
  const line = darkMode ? 'border-gray-700' : 'border-gray-200'
  return (
    <div className={`rounded-xl border ${line}`}>
      <div className={`flex items-center gap-2 px-3 py-2 border-b ${line}`}>
        <Search size={14} className="opacity-50" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search bids by title or GEM ID..."
          className={`flex-1 bg-transparent text-sm outline-none ${darkMode ? 'text-white placeholder-gray-500' : 'text-gray-900 placeholder-gray-400'}`} />
        {!single && (
          <button type="button" onClick={() => onChange(allOn ? selected.filter(id => !free.some(b => b.id === id)) : Array.from(new Set([...selected, ...free.map(b => b.id)])))}
            className="text-xs font-semibold text-[var(--brand)] whitespace-nowrap">{allOn ? 'Clear all' : 'Select all'}</button>
        )}
      </div>
      <div className="max-h-56 overflow-y-auto">
        {list.length === 0 && <p className="text-xs text-center py-4 opacity-60">No bids found.</p>}
        {list.map(b => {
          const off = disabledIds.includes(b.id)
          const on = selected.includes(b.id)
          return (
            <button type="button" key={b.id} disabled={off} onClick={() => toggle(b.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition disabled:opacity-50 disabled:cursor-not-allowed ${on ? (darkMode ? 'bg-emerald-900/30' : 'bg-emerald-50') : darkMode ? 'hover:bg-gray-700/50' : 'hover:bg-gray-50'}`}>
              <span className={`w-4 h-4 flex-shrink-0 border flex items-center justify-center ${single ? 'rounded-full' : 'rounded'} ${on ? 'bg-[var(--brand)] border-[var(--brand)] text-white' : darkMode ? 'border-gray-500' : 'border-gray-300'}`}>
                {on && <Check size={11} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{b.gemOrderId || b.title}</span>
                {b.gemOrderId && <span className="block truncate text-xs opacity-60">{b.title}</span>}
              </span>
              {off && <span className="text-[10px] opacity-60 whitespace-nowrap">current bid</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
