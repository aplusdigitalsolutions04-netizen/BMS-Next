import { query } from './db'

type Param = { name: string; value: string | null }

export interface BidStructuredFields {
  department: string | null
  bidEndDate: Date | null
  emdAmount: number | null
  epbgAmount: number | null
  bidValue: number | null
}

const find = (params: Param[], re: RegExp) => params.find((p) => re.test(p.name.trim()))?.value?.trim() || ''

// "₹ 1,25,000.00", "Rs. 50000/-", "1.5 Lakh" -> number. Returns null when nothing numeric.
export function parseAmount(raw: string | null | undefined): number | null {
  if (!raw) return null
  const s = String(raw).toLowerCase()
  if (/%|percent/.test(s)) return null   // "5.00%" is a rate, not a rupee amount
  const m = s.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/)
  if (!m) return null
  let n = parseFloat(m[1])
  if (/crore|\bcr\b/.test(s)) n *= 10_000_000
  else if (/lakh|lac/.test(s)) n *= 100_000
  return isFinite(n) ? n : null
}

// GeM prints "dd-mm-yyyy hh:mm AM/PM" (sometimes date and time are separate parameters).
export function parseBidDate(dateStr: string | null | undefined, timeStr?: string | null): Date | null {
  if (!dateStr) return null
  const text = `${dateStr} ${timeStr || ''}`.trim()
  let y: number, mo: number, d: number
  let m = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (m) {
    d = +m[1]; mo = +m[2]; y = +m[3]
  } else {
    m = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
    if (!m) return null
    y = +m[1]; mo = +m[2]; d = +m[3]
  }
  let hh = 0, mm = 0
  const t = text.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i)
  if (t) {
    hh = +t[1]; mm = +t[2]
    const ap = t[3]?.toLowerCase()
    if (ap === 'pm' && hh < 12) hh += 12
    if (ap === 'am' && hh === 12) hh = 0
  }
  const dt = new Date(y, mo - 1, d, hh, mm)
  return isNaN(dt.getTime()) || mo < 1 || mo > 12 || d < 1 || d > 31 ? null : dt
}

export function deriveBidFields(params: Param[]): BidStructuredFields {
  const emdRequired = find(params, /^emd required$/i)
  const epbgRequired = find(params, /^epbg required$/i)
  return {
    department: find(params, /^department$/i) || find(params, /^ministry$/i) || null,
    bidEndDate: parseBidDate(find(params, /^bid end date/i), find(params, /^bid end time$/i)),
    emdAmount: /^no$/i.test(emdRequired) ? null : parseAmount(find(params, /^emd amount$/i)),
    epbgAmount: /^no$/i.test(epbgRequired) ? null : parseAmount(find(params, /^epbg amount$/i)),
    bidValue: parseAmount(find(params, /^(estimated bid value|bid value|estimated value)$/i)),
  }
}

// One-time fill-in for bids saved before the structured columns existed: only touches rows
// where none of the derived columns has a value yet, so it is idempotent and never overwrites
// anything a user edited by hand.
export async function backfillBidFields(): Promise<number> {
  const bids = await query<{ id: string }>(
    `SELECT id FROM biddocument
     WHERE isDeleted = 0 AND bidEndDate IS NULL AND emdAmount IS NULL AND epbgAmount IS NULL
       AND bidValue IS NULL AND department IS NULL`
  )
  let updated = 0
  for (const b of bids) {
    const params = await query<{ name: string; value: string | null }>(
      `SELECT parameter_name AS name, parameter_value AS value FROM bid_parameters WHERE bidDocumentId = ?`,
      [b.id]
    )
    if (params.length === 0) continue
    const f = deriveBidFields(params)
    if (!f.department && !f.bidEndDate && f.emdAmount === null && f.epbgAmount === null && f.bidValue === null) continue
    await query(
      `UPDATE biddocument SET department = ?, bidEndDate = ?, emdAmount = ?, epbgAmount = ?, bidValue = ? WHERE id = ?`,
      [f.department, f.bidEndDate, f.emdAmount, f.epbgAmount, f.bidValue, b.id]
    )
    updated++
  }
  return updated
}
