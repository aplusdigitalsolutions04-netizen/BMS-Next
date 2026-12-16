import { query, migrateIdToGuid } from '@/lib/db'

// Bid result tracking: which statuses need a reason / count as "completed", the reason master, and the
// history of every status change. The statuses themselves stay in masterdata (BID_STATUS group).
let ensured = false
export async function ensureBidStatusTables() {
  if (ensured) return
  await query(`CREATE TABLE IF NOT EXISTS bid_status_setting (
    code VARCHAR(60) NOT NULL PRIMARY KEY,
    needsReason TINYINT(1) NOT NULL DEFAULT 0,
    isComplete TINYINT(1) NOT NULL DEFAULT 0,
    stage VARCHAR(10) NOT NULL DEFAULT 'AFTER'
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
  await query(`CREATE TABLE IF NOT EXISTS bid_reason (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    reason VARCHAR(255) NOT NULL,
    statusCodes TEXT NULL,
    isActive TINYINT(1) NOT NULL DEFAULT 1,
    createdOn DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
  await query(`CREATE TABLE IF NOT EXISTS bid_status_history (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    bidId VARCHAR(36) NOT NULL,
    fromStatus VARCHAR(60) NULL,
    toStatus VARCHAR(60) NOT NULL,
    reasonId VARCHAR(36) NULL,
    reasonText VARCHAR(255) NULL,
    remarks TEXT NULL,
    changedBy VARCHAR(128) NULL,
    changedOn DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_bsh_bid (bidId, changedOn)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)

  // Stage of a status: BEFORE = given while the bid is still being prepared, AFTER = given once the bid is marked complete, BOTH = either.
  let stageAdded = false
  try { await query("ALTER TABLE bid_status_setting ADD COLUMN stage VARCHAR(10) NOT NULL DEFAULT 'AFTER'"); stageAdded = true } catch { /* already there */ }
  await query('ALTER TABLE biddocument ADD COLUMN isCompleted TINYINT(1) NOT NULL DEFAULT 0').catch(() => {})
  await query('ALTER TABLE biddocument ADD COLUMN completedOn DATETIME NULL').catch(() => {})
  await query('ALTER TABLE biddocument ADD COLUMN completedBy VARCHAR(128) NULL').catch(() => {})
  await migrateIdToGuid('bid_status_history')
  await query('ALTER TABLE bid_status_history MODIFY changedOn DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)').catch(() => {})

  // The result statuses (the four evaluation-stage ones already exist).
  const extra: [string, string, number][] = [['BID_WON', 'Bid Won', 5], ['BID_LOST', 'Bid Lost', 6], ['BID_CANCELLED', 'Bid Cancelled', 7], ['BID_IN_PREPARATION', 'In Preparation', 0], ['BID_DOCS_PENDING', 'Documents Pending', 0]]
  for (const [code, value, sort] of extra) {
    await query(`INSERT INTO masterdata (code, groupCode, value, sortOrder, isDeleted) VALUES (?, 'BID_STATUS', ?, ?, 0) ON DUPLICATE KEY UPDATE isDeleted = 0`, [code, value, sort]).catch(() => {})
  }
  // First-time defaults only; never overwrites what an Admin set later.
  const defaults: [string, number, string][] = [
    ['BID_IN_PREPARATION', 0, 'BEFORE'], ['BID_DOCS_PENDING', 0, 'BEFORE'],
    ['EVAL_SINGLE_PACKET', 0, 'AFTER'], ['FIN_EVAL_TWO_PACKET', 0, 'AFTER'], ['TECH_EVALUATED', 0, 'AFTER'],
    ['BID_RA_AWARDED', 0, 'AFTER'], ['BID_WON', 0, 'AFTER'], ['BID_LOST', 1, 'AFTER'], ['BID_CANCELLED', 1, 'BOTH'],
  ]
  for (const [c, n, st] of defaults) await query('INSERT IGNORE INTO bid_status_setting (code, needsReason, stage) VALUES (?,?,?)', [c, n, st])
  if (stageAdded) await query("UPDATE bid_status_setting SET stage = 'BOTH' WHERE code = 'BID_CANCELLED'")

  const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM bid_reason')
  if (!n) {
    const seed: [string, string[]][] = [
      ['Technically disqualified', ['BID_LOST']], ['Price too high (L1 was lower)', ['BID_LOST']], ['Documents incomplete', ['BID_LOST']],
      ['Cancelled by buyer', ['BID_CANCELLED']], ['Bid withdrawn by us', ['BID_CANCELLED']], ['Not interested / not feasible', ['BID_CANCELLED']],
    ]
    for (const [r, codes] of seed) await query('INSERT INTO bid_reason (id, reason, statusCodes) VALUES (?,?,?)', [crypto.randomUUID(), r, JSON.stringify(codes)])
  }
  ensured = true
}

export type Stage = 'BEFORE' | 'AFTER' | 'BOTH'
export interface StatusRow { code: string; value: string; needsReason: boolean; stage: Stage }
export async function getStatusRows(): Promise<StatusRow[]> {
  await ensureBidStatusTables()
  const rows = await query<{ code: string; value: string; needsReason: number | null; stage: string | null }>(
    `SELECT m.code, m.value, s.needsReason, s.stage FROM masterdata m LEFT JOIN bid_status_setting s ON s.code = m.code
     WHERE m.groupCode = 'BID_STATUS' AND m.isDeleted = 0 ORDER BY m.sortOrder ASC`)
  return rows.map(r => ({ code: r.code, value: r.value, needsReason: !!r.needsReason, stage: (['BEFORE', 'AFTER', 'BOTH'].includes(r.stage || '') ? r.stage : 'AFTER') as Stage }))
}
