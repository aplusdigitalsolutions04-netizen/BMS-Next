// Reads the fixed "Bid Details" header of a GeM bid PDF straight from the extracted text, without AI.
// GeM prints these as "<hindi label>/English label<value>" on one line (the English label and its value run
// together), so a regex on the English label is far more dependable than asking the model to find them.
// Every field is optional: a value is returned only when the PDF clearly has it, otherwise the AI's answer is kept.
export interface GemHeader { [name: string]: string }

const clean = (s: string | undefined) => (s || '').replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(/,/g, ''))

export function parseGemHeader(text: string): GemHeader {
  const out: GemHeader = {}
  if (!text) return out
  const t = text.replace(/\r/g, '')
  const set = (k: string, v: string | undefined) => { const c = clean(v); if (c) out[k] = c }

  set('Bid Number', t.match(/GEM\/\d{4}\/B\/\d+/i)?.[0])

  const end = t.match(/Bid End Date\s*\/\s*Time\s*(\d{1,2}-\d{1,2}-\d{4})\s+(\d{1,2}:\d{2})/i)
  if (end) { set('Bid End Date', end[1]); set('Bid End Time', end[2]) }

  set('Ministry', t.match(/Ministry\s*\/\s*State Name\s*([^\n]+)/i)?.[1])
  set('Department', t.match(/Department Name\s*([^\n]+)/i)?.[1])

  const est = t.match(/Estimated Bid Value\s*(\d[\d,]*(?:\.\d+)?)/i)?.[1]
  if (est) set('Estimated Bid Value', est)

  // EMD: an "EMD Amount" line is printed only when EMD applies; 0 means exempt.
  const emd = t.match(/EMD Amount\s*(\d[\d,]*(?:\.\d+)?)/i)?.[1]
  if (emd !== undefined) {
    if (num(emd) > 0) { set('EMD Required', 'Yes'); set('EMD Amount', emd) } else set('EMD Required', 'No')
  }

  // ePBG is given as a percentage of the contract value; turn it into rupees when the bid value is known.
  const pct = t.match(/ePBG Percentage\s*\(%\)\s*(\d+(?:\.\d+)?)/i)?.[1]
  if (pct !== undefined) {
    if (Number(pct) > 0) {
      set('EPBG Required', 'Yes')
      if (est) set('EPBG Amount', String(Math.round((num(est) * Number(pct)) / 100)))
      else set('EPBG Amount', `${pct}%`)
    } else set('EPBG Required', 'No')
  }

  const ra = t.match(/Bid to RA enabled\s*(Yes|No)/i)?.[1]
  if (ra) {
    set('RA Required', ra[0].toUpperCase() + ra.slice(1).toLowerCase())
    if (/^yes$/i.test(ra)) set('RA Type', t.match(/RA Qualification Rule\s*([^\n]+)/i)?.[1])
  }
  return out
}

// Writes the PDF-read values over the AI's parameter list (adding a row when the AI skipped the field).
export function applyGemHeader(parameters: { name: string; value: string | null }[], header: GemHeader) {
  for (const [name, value] of Object.entries(header)) {
    const p = parameters.find((x) => x?.name === name)
    if (p) p.value = value
    else parameters.push({ name, value })
  }
  return parameters
}
