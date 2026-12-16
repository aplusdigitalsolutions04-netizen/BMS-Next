import { query } from './db'
import { checkEligibility, splitRequiredDocuments } from './eligibility'

// Server-side twin of the "Compulsory documents" checklist on the Bid Submission Files page: which of the documents a
// bid asks for ("Document Details") still have no uploaded file. Generated T&C files do not count as uploads.
export async function missingRequiredDocs(bidId: string): Promise<{ required: number; missing: string[] }> {
  const [p] = await query<{ v: string | null }>(
    `SELECT parameter_value AS v FROM bid_parameters WHERE bidDocumentId = ? AND LOWER(parameter_name) = 'document details' LIMIT 1`, [bidId])
  const required = splitRequiredDocuments(p?.v)
  if (!required.length) return { required: 0, missing: [] }
  const docs = await query<{ id: string; title: string; fileName: string | null }>(
    `SELECT d.id, d.title, dm.fileName FROM document d LEFT JOIN documentmeta dm ON dm.documentId = d.id
     WHERE d.bidDocumentId = ? AND d.isDeleted = 0`, [bidId])
  const uploaded = docs.filter(d => !d.fileName?.startsWith('generated_'))
  const rows = checkEligibility(required, uploaded.map(d => ({ id: d.id, title: d.title, keywords: d.fileName, category: null, expiryDate: null })))
  return { required: required.length, missing: rows.filter(r => r.status === 'MISSING').map(r => r.required) }
}
