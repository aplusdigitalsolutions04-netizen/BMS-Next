/* eslint-disable @typescript-eslint/no-explicit-any */
import { query, migrateIdToGuid } from '@/lib/db'
import { getCourierValues } from '@/lib/courierSettings'

// Every call to the India Post API is written here (request and India Post's answer), so the answers can be
// downloaded as a test report and sent to India Post for UAT verification. Passwords are masked and the
// Authorization header is never stored. Rows older than 60 days are removed.
let ensured = false
async function ensure() {
  if (ensured) return
  await query(`
    CREATE TABLE IF NOT EXISTS india_post_api_log (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      calledAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      api VARCHAR(60) NOT NULL,
      method VARCHAR(8) NOT NULL,
      url VARCHAR(600) NOT NULL,
      request LONGTEXT NULL,
      status INT NULL,
      ok TINYINT(1) NOT NULL DEFAULT 0,
      response LONGTEXT NULL,
      ms INT NULL,
      INDEX idx_ipl_api (api, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  await migrateIdToGuid('india_post_api_log')
  await query('DELETE FROM india_post_api_log WHERE calledAt < NOW() - INTERVAL 60 DAY').catch(() => {})
  ensured = true
}

/** Readable name of the India Post API a URL belongs to. */
export function apiNameOf(url: string): string {
  const u = url.toLowerCase()
  if (u.includes('/access/login')) return '1. Login (token)'
  if (u.includes('/pincode-search')) return '2. Pincode search'
  if (u.includes('/speed-post/tariffs')) return '3. Tariff - Speed Post'
  if (u.includes('/business-parcel-tariff')) return '4. Tariff - Business Parcel'
  if (u.includes('/process-articles')) return '5. Bulk booking'
  if (u.includes('/label/create')) return '6. Address label'
  if (u.includes('/tracking/bulk')) return '7. Tracking'
  return '8. Other'
}

// Secrets that can appear in a body (India Post's login answer carries the access token) are hidden before anything is stored.
const hideSecrets = (s: string) => s.replace(/("(?:access_token|refresh_token|id_token|token|password)"\s*:\s*")[^"]*(")/gi, '$1[hidden]$2')

const clip = (v: unknown, max = 30000): string => {
  const raw = typeof v === 'string' ? v : JSON.stringify(v ?? null)
  const s = hideSecrets(raw)
  return s.length > max ? `${s.slice(0, max)}... [cut, ${s.length} characters in all]` : s
}

export async function logApiCall(c: { url: string; method: string; request?: unknown; status?: number; response?: unknown; ms?: number }) {
  try {
    await ensure()
    await query(
      'INSERT INTO india_post_api_log (id, api, method, url, request, status, ok, response, ms) VALUES (?,?,?,?,?,?,?,?,?)',
      [crypto.randomUUID(), apiNameOf(c.url), c.method, c.url.slice(0, 600), c.request === undefined ? null : clip(c.request), c.status ?? null,
        c.status && c.status >= 200 && c.status < 300 ? 1 : 0, c.response === undefined ? null : clip(c.response), c.ms ?? null])
  } catch (err) {
    console.error('[india-post] could not write the API log:', (err as Error).message)
  }
}

export interface LogRow { id: string; calledAt: string; api: string; method: string; url: string; request: string | null; status: number | null; ok: number; response: string | null; ms: number | null }

export async function listLog(limit = 40): Promise<Omit<LogRow, 'request' | 'response'>[]> {
  await ensure()
  const n = Math.min(Math.max(Number(limit) || 40, 1), 500)
  return query<any>(`SELECT id, calledAt, api, method, url, status, ok, ms FROM india_post_api_log ORDER BY calledAt DESC LIMIT ${n}`)
}

export async function clearLog(): Promise<number> {
  await ensure()
  const r: any = await query('DELETE FROM india_post_api_log')
  return Number(r?.affectedRows || 0)
}

/** Rows for a report: the latest call of each API ("latest") or everything in time order ("all"). */
export async function reportRows(mode: 'latest' | 'all'): Promise<LogRow[]> {
  await ensure()
  if (mode === 'all') return query<LogRow>('SELECT * FROM india_post_api_log ORDER BY calledAt ASC LIMIT 2000')
  return query<LogRow>(`SELECT l.* FROM india_post_api_log l
    JOIN (SELECT api, MAX(calledAt) AS at FROM india_post_api_log GROUP BY api) m ON m.api = l.api AND m.at = l.calledAt ORDER BY l.api ASC`)
}

const pretty = (s: string | null): string => {
  if (!s) return '(empty)'
  try { return JSON.stringify(JSON.parse(s), null, 2) } catch { return s }
}
const parsed = (s: string | null): unknown => { if (!s) return null; try { return JSON.parse(s) } catch { return s } }

export async function buildReport(mode: 'latest' | 'all', format: 'txt' | 'json'): Promise<{ body: string; type: string; filename: string }> {
  const rows = await reportRows(mode)
  const v = await getCourierValues().catch(() => ({} as Record<string, string>))
  const stamp = new Date().toISOString().slice(0, 10)
  if (format === 'json') {
    return {
      body: JSON.stringify({
        title: 'India Post (DOP) UAT API test responses', generatedAt: new Date().toISOString(), baseUrl: v.baseUrl || '', customerId: v.customerId || '',
        calls: rows.map(r => ({ api: r.api, calledAt: r.calledAt, method: r.method, url: r.url, request: parsed(r.request), httpStatus: r.status, response: parsed(r.response), ms: r.ms })),
      }, null, 2),
      type: 'application/json', filename: `india-post-uat-test-responses-${stamp}.json`,
    }
  }
  const lines: string[] = [
    'INDIA POST (DOP) - UAT API TEST RESPONSES',
    `Generated: ${new Date().toISOString()}`,
    `API base URL: ${v.baseUrl || '(default UAT)'}`,
    `Customer ID: ${v.customerId || '-'}`,
    `Calls included: ${rows.length} (${mode === 'latest' ? 'latest call of each API' : 'every call, oldest first'})`,
    'Authorization header (Bearer token) and the password are not included.', '',
  ]
  for (const r of rows) {
    lines.push('='.repeat(78), `${r.api}`, '='.repeat(78),
      `Time:    ${new Date(r.calledAt).toISOString()}`, `Request: ${r.method} ${r.url}`, `HTTP:    ${r.status ?? '-'}${r.ms != null ? `   (${r.ms} ms)` : ''}`,
      'Request body:', pretty(r.request), 'Response:', pretty(r.response), '')
  }
  return { body: lines.join('\n'), type: 'text/plain; charset=utf-8', filename: `india-post-uat-test-responses-${stamp}.txt` }
}
