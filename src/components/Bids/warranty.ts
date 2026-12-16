// Warranty helpers: pull a period out of free text ("3 years", "36 months", "Warranty: one year") and compare
// what the bid asks for with what we offer.
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 }

export interface WarrantyInfo { months: number; label: string }

const fmt = (months: number) => (months % 12 === 0 ? `${months / 12} year${months === 12 ? '' : 's'}` : `${months} months`)

/** First warranty / guarantee period found in `text`, or null. */
export function parseWarranty(text: string | null | undefined): WarrantyInfo | null {
  if (!text) return null
  // Only look at lines/sentences that talk about warranty, so "delivery in 30 days" is never read as one.
  const parts = String(text).split(/\r?\n|\.\s|;/).filter(p => /warrant|guarantee/i.test(p))
  for (const p of parts) {
    const m = p.match(/(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|ten)\s*(?:\(\d+\)\s*)?[-\s]*(years?|yrs?|months?|mos?)/i)
    if (!m) continue
    const n = WORDS[m[1].toLowerCase()] ?? parseFloat(m[1])
    const months = /^y/i.test(m[2]) ? Math.round(n * 12) : Math.round(n)
    if (months > 0) return { months, label: fmt(months) }
  }
  return null
}

export type WarrantyVerdict = 'higher' | 'meets' | 'lower' | 'unknown'

export function compareWarranty(required: WarrantyInfo | null, offered: WarrantyInfo | null): WarrantyVerdict {
  if (!required || !offered) return 'unknown'
  if (offered.months > required.months) return 'higher'
  if (offered.months === required.months) return 'meets'
  return 'lower'
}

/** Warranty the bid asks for: the AI "Warranty ..." parameter first, then the buyer terms, then item specs. */
export function requiredWarrantyOf(params: { parameterName?: string; name?: string; parameterValue?: string | null; value?: string | null }[] | undefined, buyerTerms?: string | null): WarrantyInfo | null {
  const list = params || []
  const direct = list.find(p => /warrant/i.test(p.parameterName || p.name || ''))
  const fromDirect = parseWarranty(`Warranty: ${direct?.parameterValue ?? direct?.value ?? ''}`)
  if (fromDirect) return fromDirect
  const fromTerms = parseWarranty(buyerTerms)
  if (fromTerms) return fromTerms
  const specs = list.filter(p => /item specification/i.test(p.parameterName || p.name || '')).map(p => p.parameterValue ?? p.value ?? '').join('\n')
  return parseWarranty(specs)
}
