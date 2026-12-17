import { useEffect, useState } from 'react'
import axios from 'axios'
import type { AutomationSettings } from '@/lib/automationSettings'

// Settings > Automation, cached for the page. null until loaded.
let cache: AutomationSettings | null = null
const listeners = new Set<(s: AutomationSettings) => void>()
export function setAutomationCache(s: AutomationSettings) { cache = s; listeners.forEach(l => l(s)) }

export function useAutomationSettings(): AutomationSettings | null {
  const [s, setS] = useState<AutomationSettings | null>(cache)
  useEffect(() => {
    listeners.add(setS)
    axios.get('/api/automation-settings').then(r => setAutomationCache(r.data)).catch(() => {})
    return () => { listeners.delete(setS) }
  }, [])
  return s
}

// Is this bid's document area view-only right now? (mirror of lib/uploadLock.ts, used to hide the buttons)
export function bidLockInfo(s: AutomationSettings | null, bidEndDate: string | null | undefined, isAdmin: boolean, hasBypass = false): { locked: boolean; endsAt?: Date; days?: number } {
  if (!s?.uploadLock.enabled || !bidEndDate) return { locked: false }
  const end = new Date(bidEndDate)
  if (Date.now() < end.getTime() - s.uploadLock.daysBefore * 86_400_000) return { locked: false }
  if (s.uploadLock.adminExempt && isAdmin) return { locked: false }
  if (!isAdmin && hasBypass) return { locked: false }   // has the special permission "Edit locked bids"
  return { locked: true, endsAt: end, days: s.uploadLock.daysBefore }
}
