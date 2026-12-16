import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'
import { buildWeeklyReport, saveWeeklyReport } from '@/lib/weeklyReport'

// GET: the latest saved weekly reports (newest first). POST: Admin, or anyone given "Generate Weekly Report", builds one right now (never emails).
export async function GET() {
  const rows = await query<{ id: string; createdOn: string; createdBy: string | null; emailed: number; data: string }>(
    `SELECT id, createdOn, createdBy, emailed, data FROM weekly_report ORDER BY createdOn DESC LIMIT 12`)
  return NextResponse.json(rows.map(r => ({ id: r.id, createdOn: r.createdOn, createdBy: r.createdBy, emailed: !!r.emailed, data: JSON.parse(r.data) })))
}
export async function POST(req: NextRequest) {
  const denied = await requirePerm(req, 'reports:generate-weekly'); if (denied) return denied
  try {
    const name = decodeURIComponent(req.headers.get('x-user-name') || '') || 'Admin'
    const id = await saveWeeklyReport(await buildWeeklyReport(), name, false)
    return NextResponse.json({ id }, { status: 201 })
  } catch (e) { console.error('weekly report error:', e); return NextResponse.json({ error: 'Could not build the report' }, { status: 500 }) }
}
