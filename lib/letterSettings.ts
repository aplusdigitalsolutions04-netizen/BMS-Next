import { getSetting, setSetting } from '@/lib/appSettings'
import { BID_FIELD_OPTIONS } from '@/lib/letterFormat'

// Fields of the generated Terms & Conditions letter. A field is either FIXED (the same text on every
// letter) or taken from the BID (buyer name/address from the bid, signatory from the firm's contact person).
export type FieldMode = 'fixed' | 'bid'
// `sources` = which bid fields a "From bid" field is built from (toName / toAddress only).
export interface LetterField { mode: FieldMode; value: string; sources?: string[] }
export interface LetterSettings {
  toName: LetterField
  toAddress: LetterField
  closing: LetterField        // "Thanks"
  signatory: LetterField      // name under the closing
  forLine: LetterField        // "For {firm}" -- {firm} is replaced by the firm name
  designation: LetterField    // "Proprietor"
  stampText: LetterField      // "(Sign & Stamp)"
  authText: LetterField       // "Authorized Signatory"
}

export const BID_SOURCED: (keyof LetterSettings)[] = ['toName', 'toAddress', 'signatory']

export const LETTER_DEFAULTS: LetterSettings = {
  toName: { mode: 'bid', value: '', sources: ['Ministry', 'Department'] },
  toAddress: { mode: 'bid', value: '', sources: ['Bid Address'] },
  closing: { mode: 'fixed', value: 'Thanks' },
  signatory: { mode: 'bid', value: '' },
  forLine: { mode: 'fixed', value: 'For {firm}' },
  designation: { mode: 'fixed', value: 'Proprietor' },
  stampText: { mode: 'fixed', value: '(Sign & Stamp)' },
  authText: { mode: 'fixed', value: 'Authorized Signatory' },
}

function cleanSources(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined
  const ok = v.filter((x): x is string => typeof x === 'string' && BID_FIELD_OPTIONS.includes(x as typeof BID_FIELD_OPTIONS[number]))
  return ok.length ? ok : undefined
}

export async function getLetterSettings(): Promise<LetterSettings> {
  let saved: Partial<Record<keyof LetterSettings, Partial<LetterField>>> = {}
  try { saved = JSON.parse((await getSetting('letterSettings')) || '{}') } catch { /* use defaults */ }
  const out = { ...LETTER_DEFAULTS } as LetterSettings
  for (const k of Object.keys(LETTER_DEFAULTS) as (keyof LetterSettings)[]) {
    const s = saved[k]
    const mode: FieldMode = BID_SOURCED.includes(k) && s?.mode === 'bid' ? 'bid' : s?.mode === 'fixed' ? 'fixed' : LETTER_DEFAULTS[k].mode
    out[k] = { mode, value: typeof s?.value === 'string' ? s.value.slice(0, 500) : LETTER_DEFAULTS[k].value }
    if (LETTER_DEFAULTS[k].sources) out[k].sources = cleanSources(s?.sources) ?? LETTER_DEFAULTS[k].sources
  }
  return out
}

export async function saveLetterSettings(s: Partial<LetterSettings>): Promise<LetterSettings> {
  const cur = await getLetterSettings()
  for (const k of Object.keys(cur) as (keyof LetterSettings)[]) {
    const n = s[k]
    if (n) {
      const prev = cur[k].sources
      cur[k] = { mode: BID_SOURCED.includes(k) && n.mode === 'bid' ? 'bid' : 'fixed', value: String(n.value ?? '').slice(0, 500) }
      if (LETTER_DEFAULTS[k].sources) cur[k].sources = cleanSources(n.sources) ?? prev
    }
  }
  await setSetting('letterSettings', JSON.stringify(cur))
  return cur
}

// The value a field takes: its fixed text, or the bid's own value when it is set to "Bid" (falling back to the fixed text if the bid has none).
export function pickField(f: LetterField, fromBid: string): string {
  return f.mode === 'bid' ? (fromBid.trim() || f.value.trim()) : f.value.trim()
}
