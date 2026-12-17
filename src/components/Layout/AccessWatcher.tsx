'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { ShieldAlert } from 'lucide-react'
import { useApp } from '../../store/AppContext'
import { menuItems } from './Sidebar'

// Tells a logged-in user, without a re-login, when an admin changes what they are allowed to do.
//  - something REMOVED  -> a message listing it; pressing OK takes them to the dashboard
//  - something ADDED    -> a small toast (the menu already updates by itself)
// The signed-in user is kept fresh by AppContext (SYNC_CURRENT_USER); this only compares before/after.

const ACTION_LABELS: Record<string, string> = {
  create: 'Create', edit: 'Edit', delete: 'Delete', view: 'View', download: 'Download',
  upload: 'Upload', approve: 'Approve', archive: 'Archive',
  'bid:edit-parameters': 'Edit Bid Parameters', 'show:assign-column': 'See the Assigned-To column', 'reports:generate-weekly': 'Generate the weekly report', 'bid:edit-after-lock': 'Edit bids after they are locked',
}

function label(perm: string): string {
  if (perm.startsWith('tab:')) {
    const id = perm.slice(4)
    return menuItems.find(m => m.id === id)?.label || id
  }
  return ACTION_LABELS[perm] || perm
}

export default function AccessWatcher() {
  const { state, dispatch } = useApp()
  const router = useRouter()
  const prev = useRef<{ userId: string; perms: Set<string> } | null>(null)
  const [revoked, setRevoked] = useState<string[]>([])

  const user = state.currentUser
  const role = user ? state.roles.find(r => r.id === user.roleId) : undefined

  // What this user can do right now: their own custom list if one is saved, otherwise the role's list.
  // (Admins can open every tab.)
  let perms: Set<string> | null = null
  if (user) {
    let list: string[] | null = null
    if (user.roleId === 'ADMIN') {
      list = [...(role?.permissions || []), ...menuItems.map(m => `tab:${m.id}`)]
    } else if (user.customPermissions) {
      try { list = JSON.parse(user.customPermissions) } catch { list = null }
    }
    if (!list && role) list = role.permissions as string[]
    // Until the role list has loaded the picture is incomplete (an admin's action permissions come from it),
    // so nothing is compared yet -- otherwise the page finishing loading would look like "access added".
    if (list && role) perms = new Set(list)
  }
  const signature = perms ? [...perms].sort().join('|') : ''

  useEffect(() => {
    if (!user || !perms) return          // role list not loaded yet: wait, so the first load is not mistaken for a change
    const before = prev.current
    prev.current = { userId: user.id, perms }
    if (!before || before.userId !== user.id) return
    const removed = [...before.perms].filter(p => !perms!.has(p))
    const added = [...perms].filter(p => !before.perms.has(p))
    if (removed.length) setRevoked(removed.map(label))
    else if (added.length) toast.success(`Your access was updated: ${added.map(label).slice(0, 4).join(', ')}${added.length > 4 ? ` +${added.length - 4} more` : ''}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, user?.id])

  if (revoked.length === 0) return null

  const dark = state.darkMode
  function ok() {
    setRevoked([])
    dispatch({ type: 'SET_VIEW', payload: 'dashboard' })
    router.push('/dashboard')
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div role="alertdialog" aria-modal="true" className={`w-full max-w-md rounded-2xl shadow-2xl p-6 ${dark ? 'bg-gray-800 text-gray-100' : 'bg-white text-gray-900'}`}>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-amber-100 text-amber-600 flex-shrink-0"><ShieldAlert size={20} /></div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold">Access changed</h3>
            <p className={`text-sm mt-1 ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
              An administrator has revoked these permissions from your account:
            </p>
          </div>
        </div>
        <ul className={`mt-3 max-h-48 overflow-y-auto rounded-xl border px-4 py-3 text-sm space-y-1 ${dark ? 'border-gray-700 bg-gray-900/40' : 'border-gray-200 bg-gray-50'}`}>
          {revoked.map((r, i) => <li key={i} className="flex gap-2"><span className="text-red-500">-</span><span>{r}</span></li>)}
        </ul>
        <p className={`text-xs mt-3 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>You do not need to log in again. Press OK to go to the dashboard.</p>
        <div className="mt-5 flex justify-end">
          <button autoFocus onClick={ok} className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition">OK</button>
        </div>
      </div>
    </div>
  )
}
