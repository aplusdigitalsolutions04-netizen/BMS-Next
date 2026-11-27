import { query } from '@/lib/db'
import { encryptSecret, decryptSecret } from '@/lib/credentialsCrypto'
import { INDIAPOST_FIELDS, type CourierField } from '@/lib/courierFields'

// India Post account / booking / sender settings, edited on the Courier Settings page. One row per courier
// ("indiapost"), passwords AES-encrypted. A field left empty falls back to its old INDIAPOST_* env variable.
export const PROVIDER = 'indiapost'

let ensured = false
async function ensureTable() {
  if (ensured) return
  await query(`
    CREATE TABLE IF NOT EXISTS courier_settings (
      provider VARCHAR(40) NOT NULL PRIMARY KEY,
      config LONGTEXT NOT NULL,
      updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updatedBy VARCHAR(128) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  ensured = true
}

type Raw = Record<string, string>
export type CourierValues = Record<string, string>

const g = globalThis as unknown as { __courierSettingsCache?: { at: number; values: CourierValues } | null }
const TTL_MS = 15 * 1000

async function readRaw(): Promise<Raw> {
  await ensureTable()
  const rows = await query<{ config: string }>('SELECT config FROM courier_settings WHERE provider = ?', [PROVIDER])
  try { return rows[0] ? JSON.parse(rows[0].config) : {} } catch { return {} }
}

// A pasted "NAME=" prefix, quotes, or an endpoint left on the end of the URL are tidied, never rejected.
function tidyUrl(f: CourierField, v: unknown): string {
  return String(v ?? '').trim().replace(/^["']|["']$/g, '').replace(new RegExp(`^${f.env}\\s*=\\s*`, 'i'), '')
    .replace(/\/+$/, '').replace(/\/(access\/login|tracking\/bulk)$/i, '')
}
const fromEnv = (f: CourierField) => { const e = process.env[f.env] ?? ''; return f.kind === 'url' ? tidyUrl(f, e) : e }

/** Effective values (Settings first, then the old env variable) with the password decrypted. Server use only. */
export async function getCourierValues(): Promise<CourierValues> {
  if (g.__courierSettingsCache && Date.now() - g.__courierSettingsCache.at < TTL_MS) return g.__courierSettingsCache.values
  const raw = await readRaw()
  const values: CourierValues = {}
  for (const f of INDIAPOST_FIELDS) {
    let v = raw[f.key] ?? ''
    if (v && f.secret) { try { v = decryptSecret(v) } catch { v = '' } }
    if (!v) v = fromEnv(f)
    values[f.key] = f.kind === 'url' ? tidyUrl(f, v) : String(v).trim()
  }
  g.__courierSettingsCache = { at: Date.now(), values }
  return values
}

export type FormValue = { value?: string; fromEnv?: boolean; isSet?: boolean }

/** For the settings form: plain fields as saved / env, the password only as "is set". */
export async function getCourierFormValues(): Promise<Record<string, FormValue>> {
  const raw = await readRaw()
  const out: Record<string, FormValue> = {}
  for (const f of INDIAPOST_FIELDS) {
    if (f.secret) { out[f.key] = { isSet: !!(raw[f.key] || process.env[f.env]) }; continue }
    out[f.key] = { value: String(raw[f.key] || fromEnv(f) || '').trim(), fromEnv: !raw[f.key] && !!process.env[f.env] }
  }
  return out
}

/** Names of the required fields that are still empty. */
export async function missingRequired(): Promise<string[]> {
  const v = await getCourierValues()
  return INDIAPOST_FIELDS.filter(f => f.required && !v[f.key]).map(f => f.label)
}

function clean(f: CourierField, v: unknown): string {
  let s = String(v ?? '').trim()
  if (f.kind === 'url') {
    s = tidyUrl(f, s)
    if (s && !/^https?:\/\/\S+$/i.test(s)) throw new Error(`${f.label} must start with http:// or https://`)
  } else if (f.kind === 'pincode') {
    if (s && !/^\d{6}$/.test(s)) throw new Error(`${f.label} must be 6 digits`)
  } else if (f.kind === 'mobile') {
    s = s.replace(/\D/g, '').slice(-10)
    if (s && s.length !== 10) throw new Error(`${f.label} must be 10 digits`)
  } else if (f.kind === 'number') {
    if (s && !/^\d+$/.test(s)) throw new Error(`${f.label} must be a number`)
  } else if (f.kind === 'prefix') {
    s = s.toUpperCase()
    if (s && !/^[A-Z]{2}$/.test(s)) throw new Error(`${f.label} must be 2 letters`)
  }
  return s
}

/** values: { key: string }. An empty password keeps the saved one. */
export async function saveCourierValues(values: Record<string, unknown>, actor: string) {
  const raw = await readRaw()
  for (const f of INDIAPOST_FIELDS) {
    if (!(f.key in values)) continue
    if (f.secret) {
      const v = String(values[f.key] ?? '')
      if (v) raw[f.key] = encryptSecret(v) as string
    } else {
      raw[f.key] = clean(f, values[f.key])
    }
  }
  for (const [k, label] of [['barcodeStart', 'Speed Post'], ['barcodeEnd', 'Speed Post'], ['bpBarcodeStart', 'Business Parcel'], ['bpBarcodeEnd', 'Business Parcel']]) {
    if (raw[k] && !/^\d{1,8}$/.test(raw[k])) throw new Error(`${label} barcode series must be a serial of up to 8 digits (without the check digit)`)
  }
  if (raw.barcodeStart && raw.barcodeEnd && Number(raw.barcodeStart) > Number(raw.barcodeEnd)) {
    throw new Error("Speed Post barcode series 'from' must not be greater than 'to'")
  }
  if (raw.bpBarcodeStart && raw.bpBarcodeEnd && Number(raw.bpBarcodeStart) > Number(raw.bpBarcodeEnd)) {
    throw new Error("Business Parcel barcode series 'from' must not be greater than 'to'")
  }
  await ensureTable()
  await query(
    'INSERT INTO courier_settings (provider, config, updatedBy) VALUES (?,?,?) ON DUPLICATE KEY UPDATE config = VALUES(config), updatedBy = VALUES(updatedBy)',
    [PROVIDER, JSON.stringify(raw), actor || null]
  )
  g.__courierSettingsCache = null
}
