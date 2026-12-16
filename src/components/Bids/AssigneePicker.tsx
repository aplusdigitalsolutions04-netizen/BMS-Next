'use client'
import { useState } from 'react'
import { Check, ChevronDown, Users } from 'lucide-react'

// A bid can be assigned to several users, or to everyone. The assignment is stored as text in the existing
// "assigned to" field: user names joined with ", ", or the single word "All Users".
export const ALL_USERS = 'All Users'
export const parseAssignees = (v: string | null | undefined): string[] => (v ? v.split(',').map(s => s.trim()).filter(Boolean) : [])
export const joinAssignees = (names: string[]): string | null => (names.length ? names.join(', ') : null)

interface Props {
  names: string[]               // every active user's name
  value: string                 // stored text
  onChange: (value: string) => void
  darkMode: boolean
  className?: string
}

export default function AssigneePicker({ names, value, onChange, darkMode, className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const selected = parseAssignees(value)
  const all = selected.includes(ALL_USERS) || (names.length > 0 && names.every(n => selected.includes(n)))
  const summary = all ? 'All users' : selected.length === 0 ? '- Unassigned -' : selected.length <= 2 ? selected.join(', ') : `${selected.length} users selected`

  function toggleAll() { onChange(all ? '' : ALL_USERS) }
  function toggle(n: string) {
    const base = all ? names : selected.filter(s => s !== ALL_USERS)
    const next = base.includes(n) ? base.filter(x => x !== n) : [...base, n]
    onChange(next.length === names.length && names.length > 0 ? ALL_USERS : next.join(', '))
  }
  const row = (active: boolean) => `w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition ${active ? (darkMode ? 'bg-indigo-900/40 text-indigo-300' : 'bg-indigo-50 text-indigo-700') : (darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-700 hover:bg-gray-50')}`
  const box = (active: boolean) => `w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${active ? 'bg-indigo-600 border-indigo-600 text-white' : (darkMode ? 'border-gray-500' : 'border-gray-300')}`

  return (
    <div className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-sm text-left ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`}>
        <span className="truncate">{summary}</span><ChevronDown size={15} className="flex-shrink-0 opacity-60" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className={`absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border shadow-xl overflow-hidden ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
            <button type="button" onClick={toggleAll} className={`${row(all)} font-semibold border-b ${darkMode ? 'border-gray-700' : 'border-gray-100'}`}>
              <span className={box(all)}>{all && <Check size={11} />}</span><Users size={13} /> All users
            </button>
            <div className="max-h-48 overflow-y-auto">
              {names.map(n => {
                const on = all || selected.includes(n)
                return <button type="button" key={n} onClick={() => toggle(n)} className={row(on)}><span className={box(on)}>{on && <Check size={11} />}</span><span className="truncate">{n}</span></button>
              })}
            </div>
            <button type="button" onClick={() => setOpen(false)} className={`w-full py-2 text-xs font-semibold border-t ${darkMode ? 'border-gray-700 text-indigo-300' : 'border-gray-100 text-indigo-600'}`}>Done</button>
          </div>
        </>
      )}
    </div>
  )
}
