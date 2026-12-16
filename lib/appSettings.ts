import { query } from '@/lib/db'

// Small key/value store for portal-wide settings an Admin can change (e.g. the upload size limit).
let ensured = false
async function ensure() {
  if (ensured) return
  await query(`
    CREATE TABLE IF NOT EXISTS app_setting (
      k VARCHAR(80) NOT NULL PRIMARY KEY,
      v TEXT NULL,
      updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  ensured = true
}

export const MAX_UPLOAD_MB_LIMIT = 200     // next.config.ts middlewareClientMaxBodySize is 200mb, so nothing larger can arrive
export const DEFAULT_UPLOAD_MB = 200

export async function getSetting(key: string): Promise<string | null> {
  await ensure()
  const rows = await query<{ v: string | null }>('SELECT v FROM app_setting WHERE k = ?', [key])
  return rows[0]?.v ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensure()
  await query('INSERT INTO app_setting (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [key, value])
}

export async function getUploadSettings(): Promise<{ maxFileMb: number; maxFilesPerUpload: number }> {
  const mb = Number(await getSetting('maxFileMb'))
  const n = Number(await getSetting('maxFilesPerUpload'))
  return {
    maxFileMb: mb >= 1 ? Math.min(mb, MAX_UPLOAD_MB_LIMIT) : DEFAULT_UPLOAD_MB,
    maxFilesPerUpload: n >= 1 ? Math.min(Math.floor(n), 100) : 20,
  }
}
