// India Post (CEPT) customer API client: login token, bulk tracking, pincode / tariff lookup, booking and label calls.
// Spec: "India Post - External Integrations - Approach Document" (UAT: https://test.cept.gov.in/beextcustomer/v1).
// Account details come from Courier Settings (lib/courierSettings.ts). India Post only returns tracking for articles
// booked under our own customer id, and production requires this server's static IP to be whitelisted by India Post.
import { getCourierValues, type CourierValues } from '@/lib/courierSettings'
import { DEFAULT_INDIAPOST_BASE_URL } from '@/lib/courierFields'
import { logApiCall } from '@/lib/indiaPostLog'

/* eslint-disable @typescript-eslint/no-explicit-any */
let S: CourierValues = {}

/** Reloads the saved settings (cached for a few seconds). Every async export below calls it first. */
export async function loadIndiaPostSettings(): Promise<CourierValues> {
  S = await getCourierValues()
  return S
}

// Tolerates a pasted "NAME=" prefix, quotes, and an endpoint path left on the end (e.g. .../v1/access/login).
const BASE_URL = () =>
  (S.baseUrl || DEFAULT_INDIAPOST_BASE_URL)
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^INDIAPOST_BASE_URL\s*=\s*/i, '')
    .replace(/\/+$/, '')
    .replace(/\/(access\/login|tracking\/bulk)$/i, '')
const BULK_LIMIT = 500
const REQUEST_TIMEOUT_MS = 30000

export function isIndiaPostConfigured(): boolean {
  return !!(S.username && S.password)
}

/** Loads the settings and says whether India Post login details are filled in. */
export async function indiaPostReady(): Promise<boolean> {
  await loadIndiaPostSettings()
  return isIndiaPostConfigured()
}

// Booking and file endpoints live at .../beextcustomer/, the rest under .../beextcustomer/v1/.
export const rootUrl = () => BASE_URL().replace(/\/v1$/i, '')
export const v1Url = () => BASE_URL()

// India Post sometimes answers with { message: { ... } } or a list of errors instead of plain text.
// Turn any of that into readable text (otherwise it shows up as "[object Object]").
export function plainText(v: any): string {
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map(plainText).filter(Boolean).join('; ')
  if (typeof v === 'object') {
    const inner = v.msg ?? v.message ?? v.error ?? v.detail
    if (inner !== undefined && inner !== null && inner !== v) { const t = plainText(inner); if (t) return t }
    try { return JSON.stringify(v) } catch { return String(v) }
  }
  return String(v)
}

/** India Post's error answer as one line: its message plus the field-level details (errors / detail / data), if any. */
export function explainBody(j: any): string {
  if (!j) return ''
  const main = plainText(j.message)
  const extra = plainText(j.errors ?? j.detail ?? j.details ?? j.error ?? j.data)
  return [main, extra && extra !== main ? extra : ''].filter(Boolean).join(' - ')
}

// Node's fetch reports network problems only as "fetch failed"; the real reason (ECONNRESET, ENOTFOUND, timeout...) is in err.cause.
export function explainError(err: any): string {
  const cause = err?.cause
  return cause ? `${err.message}: ${cause.code || ''} ${cause.message || ''}`.trim() : String(err?.message || err)
}

// Tokens last 15 minutes; cached on globalThis so dev hot-reload does not log in again on every request.
const gl = globalThis as unknown as { __indiaPostTokens?: Map<string, { token: string; expiresAt: number }> }
async function getToken(force = false): Promise<string> {
  await loadIndiaPostSettings()
  // A token belongs to one account + server: ignore it once the login details or URL are changed in Settings.
  const who = `${S.username}@${BASE_URL()}`
  const tokens = gl.__indiaPostTokens || (gl.__indiaPostTokens = new Map())
  const cached = tokens.get(who)
  if (!force && cached && cached.expiresAt > Date.now() + 30 * 1000) return cached.token
  if (!isIndiaPostConfigured()) throw new Error('India Post is not configured (fill in the username and password in Courier Settings).')

  const loginUrl = `${BASE_URL()}/access/login`
  const t0 = Date.now()
  const res = await fetch(loginUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: S.username, password: S.password }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const rawText = await res.text().catch(() => '')
  await logApiCall({ url: loginUrl, method: 'POST', request: { username: S.username, password: '********' }, status: res.status, response: rawText, ms: Date.now() - t0 })
  let json: any = null
  try { json = JSON.parse(rawText) } catch { /* not JSON */ }
  if (!res.ok || !json?.success || !json?.data?.access_token) {
    // Say WHERE we logged in and WHAT came back, so a wrong URL / wrong account shows up straight away.
    const said = explainBody(json) || rawText.replace(/\s+/g, ' ').slice(0, 300)
    throw new Error(`India Post login failed (${res.status}) at ${loginUrl}${said ? `: ${said}` : ' (the server sent no message)'}`)
  }
  tokens.set(who, { token: json.data.access_token, expiresAt: Date.now() + (Number(json.data.expires_in) || 900) * 1000 })
  return json.data.access_token
}

/** Logs in with the saved details (used by the "Test connection" button). */
export async function testIndiaPostLogin(): Promise<true> {
  await getToken(true)
  return true
}

async function authedFetch(url: string, init: RequestInit): Promise<Response> {
  const send = (token: string) => fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  let res = await send(await getToken())
  if (res.status === 401) res = await send(await getToken(true)) // token expired early: log in again once
  return res
}

function failure(res: Response, json: any, what: string): Error {
  const detail = explainBody(json)
  return new Error(`India Post ${what} failed (${res.status})${detail ? `: ${detail}` : ''}`)
}

async function indiaPostGet(url: string, query: Record<string, unknown> = {}): Promise<any> {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]))
  const fullUrl = `${url}${qs.toString() ? `?${qs}` : ''}`
  const t0 = Date.now()
  const res = await authedFetch(fullUrl, { method: 'GET' })
  const json: any = await res.json().catch(() => null)
  await logApiCall({ url: fullUrl, method: 'GET', status: res.status, response: json, ms: Date.now() - t0 })
  if (!res.ok || json?.success === false) throw failure(res, json, 'request')
  return json
}

export async function indiaPostPostJson(url: string, body: unknown): Promise<{ res: Response; json: any }> {
  const t0 = Date.now()
  const res = await authedFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json: any = await res.json().catch(() => null)
  await logApiCall({ url, method: 'POST', request: body, status: res.status, response: json, ms: Date.now() - t0 })
  return { res, json }
}

/** POST JSON, return the raw response bytes (for the label PDF). */
export async function indiaPostPostRaw(url: string, body: unknown) {
  const t0 = Date.now()
  const res = await authedFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const buffer = Buffer.from(await res.arrayBuffer())
  const contentType = res.headers.get('content-type') || ''
  const isPdf = /pdf/i.test(contentType) || buffer.subarray(0, 4).toString() === '%PDF'
  await logApiCall({ url, method: 'POST', request: body, status: res.status, response: isPdf ? `[PDF file received, ${buffer.length} bytes]` : buffer.toString('utf8'), ms: Date.now() - t0 })
  return { res, buffer, contentType }
}

/** Pincode -> delivery post offices usable as pickup / drop-off office (delivery_office_flag true, not BPO). */
export async function searchOffices(pincode: string): Promise<any[]> {
  await loadIndiaPostSettings()
  const json = await indiaPostGet(`${v1Url()}/pincode-search`, { pincode, 'office-type': 'post' })
  const list: any[] = Array.isArray(json) ? json : json?.data || []
  return list.filter(o => o.delivery_office_flag && o.office_type_code !== 'BPO')
}

/** Tariff for the products we book: SP (Speed Post, doc < 500 g or parcel) and BP (Business Parcel). */
export async function getTariff(p: {
  product: 'SP' | 'BP'; weight: number; sourcePincode: string; destinationPincode: string
  length?: unknown; width?: unknown; height?: unknown; insurance?: unknown; pod?: boolean
}): Promise<any> {
  await loadIndiaPostSettings()
  const common = { weight: p.weight, 'source-pincode': p.sourcePincode, 'destination-pincode': p.destinationPincode, length: p.length, width: p.width, height: p.height }
  if (p.product === 'BP') {
    return indiaPostGet(`${v1Url()}/business-parcel-tariff/calculate`, { 'product-code': 'BP', ...common, ins: p.insurance || undefined })
  }
  return indiaPostGet(`${v1Url()}/speed-post/tariffs`, { 'product-code': 'SP', ...common, INS: p.insurance || undefined, POD: p.pod ? 'YES' : undefined })
}

// ───────────────────────── tracking ─────────────────────────

export interface TrackEvent { at: string | null; event: string; office: string | null; remarks: string; rts: boolean }
export interface ArticleSummary {
  articleNumber: string; bookedOn: string | null; deliveredAt: string | null
  delivered: boolean; returned: boolean; onHold: boolean; outForDelivery: boolean; events: TrackEvent[]
}

/** Normalises India Post's per-article response into { events (newest first), delivered, returned, ... }. */
export function summariseArticle(entry: any): ArticleSummary {
  const booking = entry?.booking_details || {}
  const events: TrackEvent[] = (Array.isArray(entry?.tracking_details) ? entry.tracking_details : [])
    .map((e: any) => ({ at: e.date || null, event: String(e.event || '').trim(), office: e.office || null, remarks: e.remarks || '', rts: !!e.rts }))
    .sort((a: TrackEvent, b: TrackEvent) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime())

  // "Item Delivered(Addressee)" is the real delivery; "Item Delivered(Sender)" / "Item Returned to Sender" is a return (RTS).
  const deliveredEvent = events.find(e => /delivered\s*\(?\s*addressee/i.test(e.event) || (/^item delivered$/i.test(e.event) && !e.rts))
  const returned = events.some(e => /delivered\s*\(?\s*sender/i.test(e.event) || /returned to sender/i.test(e.event))
  const delivered = !!deliveredEvent || (!!booking.delivery_confirmed_on && !returned)
  const deliveredAt = deliveredEvent?.at || booking.delivery_confirmed_on || null

  return {
    articleNumber: String(booking.article_number || '').toUpperCase(),
    bookedOn: booking.booked_on || null,
    deliveredAt, delivered, returned,
    onHold: !delivered && !returned && /kept on hold/i.test(events[0]?.event || ''),
    outForDelivery: !delivered && !returned && /out for delivery/i.test(events[0]?.event || ''),
    events,
  }
}

async function postBulk(ids: string[], token: string) {
  return fetch(`${BASE_URL()}/tracking/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ bulk: ids }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
}

/** Tracks any number of articles (batched 500 at a time). Returns Map(articleNumber -> summary). */
export async function trackArticles(trackingIds: string[]): Promise<Map<string, ArticleSummary>> {
  const ids = [...new Set(trackingIds.map(t => String(t || '').trim().toUpperCase()).filter(Boolean))]
  const out = new Map<string, ArticleSummary>()
  if (ids.length === 0) return out

  let token = await getToken()
  for (let i = 0; i < ids.length; i += BULK_LIMIT) {
    const batch = ids.slice(i, i + BULK_LIMIT)
    let res = await postBulk(batch, token)
    if (res.status === 401) { token = await getToken(true); res = await postBulk(batch, token) }
    const json: any = await res.json().catch(() => null)
    await logApiCall({ url: `${BASE_URL()}/tracking/bulk`, method: 'POST', request: { bulk: batch }, status: res.status, response: json })
    if (!res.ok || json?.success === false) {
      throw new Error(`India Post tracking failed (${res.status})${explainBody(json) ? `: ${explainBody(json)}` : ''}`)
    }
    for (const entry of Array.isArray(json?.data) ? json.data : []) {
      const summary = summariseArticle(entry)
      if (summary.articleNumber) out.set(summary.articleNumber, summary)
    }
  }
  return out
}
