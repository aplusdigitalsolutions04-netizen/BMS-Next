import { getSetting, setSetting } from '@/lib/appSettings'

// Everything an Admin can switch on/off or tune for the automatic jobs (Settings > Automation). Stored as one JSON
// value in app_setting, so a new option never needs a database change. Nothing here is hard-coded in the jobs: they
// read these values on every run.
export interface Offset { value: number; unit: 'days' | 'hours' }
export interface AutomationSettings {
  chatEmail: boolean                                              // email people who are tagged in a bid chat
  driveAutoSync: boolean                                          // cron copies server-only files into Google Drive
  missingAlert: { enabled: boolean; daysBefore: number }          // warn assignees about missing compulsory documents
  uploadLock: { enabled: boolean; daysBefore: number; adminExempt: boolean }  // bid documents become view-only N days before the bid ends
  weekly: { enabled: boolean; email: boolean; day: number }       // build a weekly report (day 0=Sunday..6); email it too only if email=true
  deadline: { enabled: boolean; offsets: Offset[] }               // "bid closes in ..." reminders: any number of them
}

export const DEFAULT_AUTOMATION: AutomationSettings = {
  chatEmail: true,
  driveAutoSync: false,
  missingAlert: { enabled: false, daysBefore: 5 },
  uploadLock: { enabled: false, daysBefore: 3, adminExempt: true },
  weekly: { enabled: false, email: false, day: 1 },
  deadline: { enabled: true, offsets: [{ value: 7, unit: 'days' }, { value: 3, unit: 'days' }, { value: 1, unit: 'days' }] },
}

const num = (v: unknown, min: number, max: number, dflt: number) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) && n >= min && n <= max ? n : dflt
}
const bool = (v: unknown, dflt: boolean) => (typeof v === 'boolean' ? v : dflt)
export const offsetHours = (o: Offset) => (o.unit === 'days' ? o.value * 24 : o.value)

// Accepts anything (stored value or request body) and returns a complete, valid settings object.
export function sanitizeAutomation(raw: unknown): AutomationSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Record<string, unknown> & unknown>
  const d = DEFAULT_AUTOMATION
  const mA = (r.missingAlert || {}) as Record<string, unknown>
  const uL = (r.uploadLock || {}) as Record<string, unknown>
  const wk = (r.weekly || {}) as Record<string, unknown>
  const dl = (r.deadline || {}) as Record<string, unknown>

  const seen = new Set<number>()
  const offsets: Offset[] = []
  const list = Array.isArray(dl.offsets) ? dl.offsets : d.deadline.offsets
  for (const o of list as Offset[]) {
    const unit = o?.unit === 'hours' ? 'hours' : 'days'
    const value = num(o?.value, 1, unit === 'days' ? 60 : 720, 0)
    if (!value) continue
    const h = offsetHours({ value, unit })
    if (seen.has(h)) continue
    seen.add(h); offsets.push({ value, unit })
    if (offsets.length >= 10) break
  }
  offsets.sort((a, b) => offsetHours(b) - offsetHours(a))

  return {
    chatEmail: bool(r.chatEmail, d.chatEmail),
    driveAutoSync: bool(r.driveAutoSync, d.driveAutoSync),
    missingAlert: { enabled: bool(mA.enabled, d.missingAlert.enabled), daysBefore: num(mA.daysBefore, 1, 60, d.missingAlert.daysBefore) },
    uploadLock: { enabled: bool(uL.enabled, d.uploadLock.enabled), daysBefore: num(uL.daysBefore, 1, 60, d.uploadLock.daysBefore), adminExempt: bool(uL.adminExempt, d.uploadLock.adminExempt) },
    weekly: { enabled: bool(wk.enabled, d.weekly.enabled), email: bool(wk.email, d.weekly.email), day: num(wk.day, 0, 6, d.weekly.day) },
    deadline: { enabled: bool(dl.enabled, d.deadline.enabled), offsets: Array.isArray(dl.offsets) ? offsets : d.deadline.offsets },
  }
}

export async function getAutomation(): Promise<AutomationSettings> {
  try {
    const v = await getSetting('automation')
    return sanitizeAutomation(v ? JSON.parse(v) : {})
  } catch { return DEFAULT_AUTOMATION }
}

export async function saveAutomation(raw: unknown): Promise<AutomationSettings> {
  const clean = sanitizeAutomation(raw)
  await setSetting('automation', JSON.stringify(clean))
  return clean
}
