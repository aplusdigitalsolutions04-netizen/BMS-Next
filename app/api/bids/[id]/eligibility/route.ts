import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { checkEligibility, splitRequiredDocuments, type FirmDocLite } from '@/lib/eligibility'

// Compares the documents a bid asks for ("Document Details" AI parameter) with the documents
// the chosen firm has on file: Available / Expired / Missing for each requirement.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const [bid] = await query<{ firmId: string | null }>(`SELECT firmId FROM biddocument WHERE id = ? AND isDeleted = 0`, [id])
    if (!bid) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })

    const firmId = req.nextUrl.searchParams.get('firmId') || bid.firmId
    if (!firmId) return NextResponse.json({ error: 'Select a firm to check eligibility' }, { status: 400 })

    const [firm] = await query<{ id: string; name: string }>(`SELECT id, name FROM firm WHERE id = ?`, [firmId])
    if (!firm) return NextResponse.json({ error: 'Firm not found' }, { status: 404 })

    const [detail] = await query<{ value: string | null }>(
      `SELECT parameter_value AS value FROM bid_parameters WHERE bidDocumentId = ? AND parameter_name = 'Document Details' LIMIT 1`,
      [id]
    )
    const required = splitRequiredDocuments(detail?.value)

    // Live company documents count (anything not REJECTED -- older rows default to PENDING, which would
    // otherwise make every requirement look missing). Documents generated against a bid (its T&C
    // docs) are not firm credentials, so they are excluded.
    const docs = await query<FirmDocLite>(
      `SELECT d.id, d.title, dm.keywords, cat.value AS category, d.expiryDate
       FROM document d
       LEFT JOIN documentmeta dm ON dm.documentId = d.id
       LEFT JOIN masterdata cat ON cat.code = dm.categoryCode
       WHERE d.firmId = ? AND d.isDeleted = 0 AND d.isArchived = 0
         AND d.bidDocumentId IS NULL AND (dm.approvalStatus IS NULL OR dm.approvalStatus <> 'REJECTED')`,
      [firmId]
    )

    const rows = checkEligibility(required, docs)
    const summary = {
      total: rows.length,
      available: rows.filter((r) => r.status === 'AVAILABLE').length,
      expired: rows.filter((r) => r.status === 'EXPIRED').length,
      missing: rows.filter((r) => r.status === 'MISSING').length,
    }
    return NextResponse.json({ firm, summary, rows, noRequirementsFound: required.length === 0 })
  } catch (error) {
    console.error('GET /api/bids/[id]/eligibility error:', error)
    return NextResponse.json({ error: 'Failed to check eligibility' }, { status: 500 })
  }
}
