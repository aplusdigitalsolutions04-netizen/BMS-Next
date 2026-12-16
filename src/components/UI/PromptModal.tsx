'use client'

import { useEffect, useState } from 'react'
import { useApp } from '../../store/AppContext'
import Modal from './Modal'

// A small "type a value" dialog (replaces the browser's plain prompt box).
export default function PromptModal({ isOpen, title, label, initialValue = '', confirmText = 'Save', onConfirm, onClose }: {
  isOpen: boolean; title: string; label: string; initialValue?: string; confirmText?: string
  onConfirm: (value: string) => void | Promise<void>; onClose: () => void
}) {
  const { state } = useApp()
  const dark = state.darkMode
  const [value, setValue] = useState(initialValue)
  useEffect(() => { if (isOpen) setValue(initialValue) }, [isOpen, initialValue])
  const submit = () => { if (value.trim()) onConfirm(value.trim()) }
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="p-4">
        <label className={`block text-sm font-medium mb-2 ${dark ? 'text-gray-300' : 'text-gray-600'}`}>{label}</label>
        <input autoFocus value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit()}
          className={`w-full px-4 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-blue-500 ${dark ? 'bg-gray-800 border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'}`} />
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className={`flex-1 py-2.5 rounded-xl font-medium ${dark ? 'bg-gray-800 hover:bg-gray-700 text-gray-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}>Cancel</button>
          <button onClick={submit} disabled={!value.trim()} className="flex-1 py-2.5 rounded-xl font-medium bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">{confirmText}</button>
        </div>
      </div>
    </Modal>
  )
}
