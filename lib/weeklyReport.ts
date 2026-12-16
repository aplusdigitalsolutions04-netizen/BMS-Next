import { query } from './db'
import { missingRequiredDocs } from './bidChecklist'

export interface WeeklyReportData {
  period: { from: string; to: string }
  kpis: Record<string, number>
  prev: Record<string, number>
  daily: { date: string; bids: number; documents: number; messages: number }[]
  byStatus: { label: string; count: number }[]
  workload: { name: string; open: number }[]
  closing: { label: string; endsAt: string; missingDocs: number; assignedTo: string }[]
  analysis: { level: 'good' | 'info' | 'warn' | 'risk'; text: string }[]
}

const n = async (sql: string, p: unknown[] = []) => Number((await query<{ n: number }>(sql, p as never[]))[0]?.n || 0)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const pct = (a: number, b: number) => (b === 0 ? (a === 0 ? 0 : 100) : Math.round(((a - b) / b) * 100))

// Numbers + written analysis for the last 7 days (compared with the 7 days before). Everything is computed from the
// database; the written analysis is rule-based, not AI.
export async function buildWeeklyReport(): Promise<WeeklyReportData> {
  const to = new Date(), from = new Date(Date.now() - 7 * 86_400_000)
  const W = `>= DATE_SUB(NOW(), INTERVAL 7 DAY)`, P = `>= DATE_SUB(NOW(), INTERVAL 14 DAY) AND createdOn < DATE_SUB(NOW(), INTERVAL 7 DAY)`
  const [newBids, newBidsPrev, docs, docsPrev, msgs, msgsPrev] = await Promise.all([
    n(`SELECT COUNT(*) n FROM biddocument WHERE isDeleted = 0 AND createdOn ${W}`),
    n(`SELECT COUNT(*) n FROM biddocument WHERE isDeleted = 0 AND createdOn ${P}`),
    n(`SELECT COUNT(*) n FROM document WHERE isDeleted = 0 AND createdOn ${W}`),
    n(`SELECT COUNT(*) n FROM document WHERE isDeleted = 0 AND createdOn ${P}`),
    n(`SELECT COUNT(*) n FROM bid_message WHERE isDeleted = 0 AND createdOn ${W}`),
    n(`SELECT COUNT(*) n FROM bid_message WHERE isDeleted = 0 AND createdOn ${P}`),
  ])
  const [openBids, awarded, pendingApprovals, expiring, expired, notOnDrive, closingCount] = await Promise.all([
    n(`SELECT COUNT(*) n FROM biddocument WHERE isDeleted = 0 AND isCompleted = 0`),
    n(`SELECT COUNT(*) n FROM biddocument WHERE isDeleted = 0 AND bidStatus = 'BID_RA_AWARDED'`),
    n(`SELECT COUNT(*) n FROM documentmeta dm JOIN document d ON d.id = dm.documentId WHERE d.isDeleted = 0 AND dm.approvalStatus = 'PENDING'`),
    n(`SELECT COUNT(*) n FROM document WHERE isDeleted = 0 AND isArchived = 0 AND expiryDate IS NOT NULL AND expiryDate >= CURDATE() AND expiryDate < DATE_ADD(CURDATE(), INTERVAL 30 DAY)`),
    n(`SELECT COUNT(*) n FROM document WHERE isDeleted = 0 AND isArchived = 0 AND expiryDate IS NOT NULL AND expiryDate < CURDATE()`),
    n(`SELECT COUNT(*) n FROM documentmeta dm JOIN document d ON d.id = dm.documentId WHERE d.isDeleted = 0 AND dm.filePath IS NOT NULL AND dm.filePath <> '' AND NOT EXISTS (SELECT 1 FROM drive_files df WHERE df.filename = SUBSTRING_INDEX(dm.filePath, '/', -1))`),
    n(`SELECT COUNT(*) n FROM biddocument WHERE isDeleted = 0 AND isCompleted = 0 AND bidEndDate >= NOW() AND bidEndDate < DATE_ADD(NOW(), INTERVAL 7 DAY)`),
  ])

  // per day (oldest first)
  const day = async (table: string, extra = '') => {
    const rows = await query<{ d: string; c: number }>(`SELECT DATE_FORMAT(createdOn, '%Y-%m-%d') d, COUNT(*) c FROM ${table} WHERE createdOn ${W} ${extra} GROUP BY d`)
    return new Map(rows.map(r => [r.d, Number(r.c)]))
  }
  const [bd, dd, md] = await Promise.all([day('biddocument', 'AND isDeleted = 0'), day('document', 'AND isDeleted = 0'), day('bid_message', 'AND isDeleted = 0')])
  const daily = Array.from({ length: 7 }, (_, i) => {
    const d = iso(new Date(Date.now() - (6 - i) * 86_400_000))
    return { date: d, bids: bd.get(d) || 0, documents: dd.get(d) || 0, messages: md.get(d) || 0 }
  })

  const st = await query<{ label: string | null; c: number }>(
    `SELECT COALESCE(m.value, b.bidStatus, 'No status yet') label, COUNT(*) c FROM biddocument b LEFT JOIN masterdata m ON m.code = b.bidStatus
     WHERE b.isDeleted = 0 GROUP BY label ORDER BY c DESC`)
  const byStatus = st.map(r => ({ label: String(r.label), count: Number(r.c) }))

  const open = await query<{ uploadedBy: string | null }>(`SELECT uploadedBy FROM biddocument WHERE isDeleted = 0 AND isCompleted = 0`)
  const load = new Map<string, number>()
  for (const b of open) for (const nm of (b.uploadedBy || '').split(',').map(s => s.trim()).filter(Boolean)) load.set(nm, (load.get(nm) || 0) + 1)
  const workload = [...load.entries()].map(([name, o]) => ({ name, open: o })).sort((a, b) => b.open - a.open).slice(0, 10)

  const cl = await query<{ id: string; title: string; gemOrderId: string | null; bidEndDate: string; uploadedBy: string | null }>(
    `SELECT id, title, gemOrderId, bidEndDate, uploadedBy FROM biddocument WHERE isDeleted = 0 AND isCompleted = 0 AND bidEndDate >= NOW() AND bidEndDate < DATE_ADD(NOW(), INTERVAL 7 DAY) ORDER BY bidEndDate LIMIT 20`)
  const closing = []
  for (const b of cl) closing.push({ label: b.gemOrderId || b.title, endsAt: new Date(b.bidEndDate).toISOString(), missingDocs: (await missingRequiredDocs(b.id)).missing.length, assignedTo: b.uploadedBy || 'Nobody' })

  const analysis: WeeklyReportData['analysis'] = []
  const move = (what: string, a: number, b: number) => {
    const p = pct(a, b)
    analysis.push({ level: 'info', text: `${what}: ${a} this week vs ${b} last week (${p === 0 ? 'no change' : `${p > 0 ? '+' : ''}${p}%`}).` })
  }
  move('New bids', newBids, newBidsPrev); move('Documents added', docs, docsPrev); move('Chat messages', msgs, msgsPrev)
  const missingBids = closing.filter(c => c.missingDocs > 0)
  if (closing.length) analysis.push({ level: missingBids.length ? 'risk' : 'good', text: `${closing.length} bid(s) close in the next 7 days${missingBids.length ? `, and ${missingBids.length} of them still miss compulsory documents (${missingBids.slice(0, 3).map(b => b.label).join(', ')}${missingBids.length > 3 ? '...' : ''}).` : ', and all their compulsory documents are in.'}` })
  else analysis.push({ level: 'good', text: 'No bid closes in the next 7 days.' })
  if (pendingApprovals) analysis.push({ level: pendingApprovals > 5 ? 'warn' : 'info', text: `${pendingApprovals} document(s) are waiting for approval.` })
  if (expired) analysis.push({ level: 'risk', text: `${expired} document(s) have already expired and ${expiring} more expire within 30 days.` })
  else if (expiring) analysis.push({ level: 'warn', text: `${expiring} document(s) expire within 30 days.` })
  if (notOnDrive) analysis.push({ level: 'warn', text: `${notOnDrive} file(s) are saved only on the server, not in Google Drive.` })
  if (workload[0] && workload[0].open > 0 && workload.length > 1 && workload[0].open >= 2 * (workload[workload.length - 1].open || 1))
    analysis.push({ level: 'info', text: `Workload is uneven: ${workload[0].name} has ${workload[0].open} open bids, ${workload[workload.length - 1].name} has ${workload[workload.length - 1].open}.` })
  if (!newBids && !docs) analysis.push({ level: 'warn', text: 'Nothing new was added this week.' })

  return {
    period: { from: iso(from), to: iso(to) },
    kpis: { newBids, documents: docs, messages: msgs, openBids, awarded, pendingApprovals, expiring, expired, notOnDrive, closing: closingCount },
    prev: { newBids: newBidsPrev, documents: docsPrev, messages: msgsPrev },
    daily, byStatus, workload, closing, analysis,
  }
}

export async function saveWeeklyReport(data: WeeklyReportData, createdBy: string, emailed: boolean): Promise<string> {
  const id = crypto.randomUUID()
  await query(`INSERT INTO weekly_report (id, periodFrom, periodTo, createdBy, emailed, data) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, data.period.from, data.period.to, createdBy, emailed ? 1 : 0, JSON.stringify(data)])
  return id
}

export function reportAsText(d: WeeklyReportData): string {
  const k = d.kpis
  return [`Weekly report ${d.period.from} to ${d.period.to}`, '',
    `New bids: ${k.newBids} | Documents added: ${k.documents} | Chat messages: ${k.messages}`,
    `Open bids: ${k.openBids} | Awarded: ${k.awarded} | Closing in 7 days: ${k.closing}`,
    `Pending approvals: ${k.pendingApprovals} | Expiring (30 d): ${k.expiring} | Expired: ${k.expired} | Not on Drive: ${k.notOnDrive}`,
    '', 'Analysis:', ...d.analysis.map(a => `- ${a.text}`), '', 'Charts and the full report: Reports page in the portal.'].join('\n')
}
