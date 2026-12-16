// Pure helpers (no DB) shared by the browser and the server for the "To," block of the generated letter.

// Bid fields the admin can choose the "To" name / address from (names as saved on the bid).
export const BID_FIELD_OPTIONS = ['Ministry', 'Department', 'Bid Address', 'Category'] as const

export const DEFAULT_SOURCES = {
  toName: ['Ministry', 'Department'],
  toAddress: ['Bid Address'],
} as const

type Param = { name: string; value: string | null }

// Break a value into display lines: real line breaks are kept; a single long comma-separated
// line (how GeM prints addresses) is split at the commas so each part sits on its own line.
export function toLines(value: string, splitCommas = false): string[] {
  const clean = String(value || '').replace(/\r/g, '').trim()
  if (!clean) return []
  let parts = clean.split('\n')
  if (splitCommas && parts.length === 1) parts = clean.split(/\s*,\s*/)
  return parts.map(p => p.trim().replace(/[,;]+$/, '').trim()).filter(Boolean)
}

// Value of the chosen bid fields, one block per field, de-duplicated, each broken into lines.
export function pickFromBid(params: Param[], sources: readonly string[], splitCommas = false): string {
  const out: string[] = []
  for (const s of sources) {
    const p = (params || []).find(x => x.name.trim().toLowerCase() === s.trim().toLowerCase())
    for (const l of toLines(p?.value || '', splitCommas)) if (!out.some(o => o.toLowerCase() === l.toLowerCase())) out.push(l)
  }
  return out.join('\n')
}
