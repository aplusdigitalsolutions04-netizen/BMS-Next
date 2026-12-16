import { query } from '@/lib/db'

// Tables behind the Pricing Sheet (one saved sheet per bid) and the Landing Sheet (price list of items).
let ensured = false
export async function ensureSheetTables() {
  if (ensured) return
  await query(`
    CREATE TABLE IF NOT EXISTS landing_item (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      itemMfm VARCHAR(255) NULL,
      model VARCHAR(255) NULL,
      itemCode VARCHAR(120) NULL,
      linksForPrice TEXT NULL,
      link TEXT NULL,
      landingPrice DECIMAL(14,2) NULL,
      priceOn DECIMAL(14,2) NULL,
      createdOn DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedOn DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  await query(`
    CREATE TABLE IF NOT EXISTS pricing_sheet (
      bidId VARCHAR(36) NOT NULL PRIMARY KEY,
      defaults TEXT NULL,
      itemRows LONGTEXT NULL,
      updatedBy VARCHAR(128) NULL,
      updatedOn DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  ensured = true
}

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(String(v).replace(/,/g, '').replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : null
}
export const txt = (v: unknown, max = 255): string | null => {
  const s = v === null || v === undefined ? '' : String(v).trim()
  return s ? s.slice(0, max) : null
}
