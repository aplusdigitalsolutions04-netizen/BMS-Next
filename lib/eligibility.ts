export type EligibilityStatus = 'AVAILABLE' | 'EXPIRED' | 'MISSING'

export interface FirmDocLite {
  id: string
  title: string
  keywords: string | null
  category: string | null
  expiryDate: Date | string | null
}

export interface EligibilityRow {
  required: string
  status: EligibilityStatus
  matchedDocumentId: string | null
  matchedTitle: string | null
  expiryDate: string | null
}

const STOP = new Set(['of', 'the', 'and', 'for', 'a', 'an', 'to', 'in', 'on', 'copy', 'valid', 'latest', 'scanned', 'certificate', 'document', 'documents', 'proof', 'self', 'attested', 'duly', 'by', 'registration', 'criteria', 'details', 'number', 'requested', 'atc', 'relevant', 'other', 'credentials', 'evidence', 'documentary'])

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
const tokens = (s: string) => norm(s).split(' ').filter((t) => t.length > 1 && !STOP.has(t))

// "Documents Required" comes from the AI as one blob: comma / newline / semicolon / numbered
// ("1. GST  2. PAN") separated names.
export function splitRequiredDocuments(raw: string | null | undefined): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  return raw
    .split(/\r?\n|;|,|\s\d{1,2}[.)]\s|^\d{1,2}[.)]\s/)
    .map((x) => x.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s*/, '').trim())
    .filter((x) => x.length > 2 && !/^(yes|no|none|n\/a|null)$/i.test(x))
    .filter((x) => {
      const k = norm(x)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
}

// A required name matches a firm document when its significant words are covered by the
// document's title/category/keywords (>= 50% of them, and at least one) or one contains the
// other outright. This is a text heuristic, not understanding -- the UI says so.
function score(required: string, doc: FirmDocLite): number {
  const reqNorm = norm(required)
  const hay = norm([doc.title, doc.category, doc.keywords].filter(Boolean).join(' '))
  if (!reqNorm || !hay) return 0
  if (hay.includes(reqNorm) || (norm(doc.title).length > 3 && reqNorm.includes(norm(doc.title)))) return 1
  const reqTokens = tokens(required)
  if (reqTokens.length === 0) return 0
  const hayTokens = new Set(tokens(hay))
  const hit = reqTokens.filter((t) => hayTokens.has(t)).length
  const ratio = hit / reqTokens.length
  return hit >= 1 && ratio >= 0.5 ? ratio : 0
}

export function checkEligibility(requiredNames: string[], docs: FirmDocLite[], now = new Date()): EligibilityRow[] {
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)

  return requiredNames.map((required) => {
    const candidates = docs
      .map((d) => ({ d, s: score(required, d) }))
      .filter((x) => x.s > 0)
      .map(({ d, s }) => {
        const exp = d.expiryDate ? new Date(d.expiryDate) : null
        const expired = !!exp && exp.getTime() < startOfToday.getTime()
        return { d, s, expired, exp }
      })
      // Valid documents beat expired ones; then better text match; then the later expiry.
      .sort((a, b) => Number(a.expired) - Number(b.expired) || b.s - a.s || (b.exp?.getTime() ?? Infinity) - (a.exp?.getTime() ?? Infinity))

    const best = candidates[0]
    if (!best) {
      return { required, status: 'MISSING' as const, matchedDocumentId: null, matchedTitle: null, expiryDate: null }
    }
    return {
      required,
      status: best.expired ? ('EXPIRED' as const) : ('AVAILABLE' as const),
      matchedDocumentId: best.d.id,
      matchedTitle: best.d.title,
      expiryDate: best.exp ? best.exp.toISOString() : null,
    }
  })
}
