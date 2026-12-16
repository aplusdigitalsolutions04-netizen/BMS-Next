/* eslint-disable @typescript-eslint/no-explicit-any */
import { query, withNamedLock } from '@/lib/db'
import { buildBarcode } from '@/lib/indiaPostBarcode'
import { rootUrl, v1Url, indiaPostPostJson, indiaPostPostRaw, isIndiaPostConfigured, loadIndiaPostSettings, explainBody, searchOffices } from '@/lib/indiaPost'

// Creates India Post shipments (Speed Post / Business Parcel) through the Bulk Booking API, keeps the barcode numbers
// we hand out, and generates the address label. Sender details, customer / contract id and the barcode series India Post
// allotted come from Courier Settings. India Post only starts tracking an article once it is physically received at the
// booking office.

export class ApiFailure extends Error {
  status: number
  problems?: string[]
  constructor(message: string, status = 502, problems?: string[]) {
    super(message)
    this.status = status
    this.problems = problems
  }
}

// India Post issues a separate contract id and barcode series per product: Speed Post (SPP) and Business Parcel (IPP).
export type Service = 'SP' | 'BP'
export const serviceOf = (product: unknown): Service => (product === 'BP' ? 'BP' : 'SP')

export async function getBookingConfig(service: Service = 'SP') {
  const v = await loadIndiaPostSettings()
  const bp = service === 'BP'
  return {
    customerId: v.customerId,
    contractId: bp ? v.bpContractId : v.contractId,
    prefix: String((bp ? v.bpBarcodePrefix : v.barcodePrefix) || '').toUpperCase(),
    serialStart: Number(bp ? v.bpBarcodeStart : v.barcodeStart) || 0,
    serialEnd: Number(bp ? v.bpBarcodeEnd : v.barcodeEnd) || 0,
    dropoffOfficeId: v.dropoffOfficeId,
    sender: {
      name: v.senderName, company: v.senderCompany, address: v.senderAddress, city: v.senderCity, state: v.senderState,
      pincode: v.senderPincode, mobile: v.senderMobile, email: v.senderEmail,
    },
  }
}
type BookingConfig = Awaited<ReturnType<typeof getBookingConfig>>

export async function bookingMissingConfig(service: Service = 'SP'): Promise<string[]> {
  const c = await getBookingConfig(service)
  const tag = service === 'BP' ? ' (Business Parcel / IPP)' : ' (Speed Post / SPP)'
  const missing: string[] = []
  if (!isIndiaPostConfigured()) missing.push('Username / Password')
  for (const [k, v] of Object.entries({
    'Bulk customer ID': c.customerId, ['Contract ID' + tag]: c.contractId, ['Barcode prefix' + tag]: c.prefix,
    ['Barcode series from' + tag]: c.serialStart, ['Barcode series to' + tag]: c.serialEnd,
    'Sender name': c.sender.name, 'Sender address': c.sender.address, 'Sender city': c.sender.city,
    'Sender pincode': c.sender.pincode, 'Sender mobile': c.sender.mobile,
  })) if (!v) missing.push(k)
  return missing
}

let ensured = false
export async function ensureShipmentsTable() {
  if (ensured) return
  await query(`
    CREATE TABLE IF NOT EXISTS india_post_shipments (
      barcode VARCHAR(20) NOT NULL PRIMARY KEY,
      prefix CHAR(2) NOT NULL,
      serial INT NOT NULL,
      service VARCHAR(4) NOT NULL,
      articleType VARCHAR(30) NOT NULL,
      weight INT NOT NULL,
      tariff DECIMAL(10,2) NULL,
      bookingRef VARCHAR(64) NULL,
      reference VARCHAR(80) NULL,
      receiverName VARCHAR(120) NULL,
      receiverMobile VARCHAR(15) NULL,
      receiverCity VARCHAR(80) NULL,
      receiverState VARCHAR(80) NULL,
      receiverPincode CHAR(6) NULL,
      article LONGTEXT NULL,
      response LONGTEXT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'Booked',
      found TINYINT(1) NOT NULL DEFAULT 0,
      delivered TINYINT(1) NOT NULL DEFAULT 0,
      returned TINYINT(1) NOT NULL DEFAULT 0,
      events LONGTEXT NULL,
      lastEvent VARCHAR(200) NULL,
      lastEventAt DATETIME NULL,
      deliveredAt DATETIME NULL,
      trackedAt DATETIME NULL,
      trackError VARCHAR(500) NULL,
      createdBy VARCHAR(128) NULL,
      createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ips_serial (prefix, serial),
      INDEX idx_ips_status (status),
      INDEX idx_ips_created (createdAt)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)
  ensured = true
}

export async function getShipment(barcode: string): Promise<any | null> {
  await ensureShipmentsTable()
  const rows = await query<any>('SELECT * FROM india_post_shipments WHERE barcode = ?', [String(barcode || '').trim().toUpperCase()])
  return rows[0] || null
}

export async function listShipments(opts: { search?: string; status?: string; limit?: number } = {}): Promise<any[]> {
  await ensureShipmentsTable()
  const where: string[] = []
  const params: any[] = []
  if (opts.status) { where.push('status = ?'); params.push(opts.status) }
  if (opts.search) {
    where.push('(barcode LIKE ? OR receiverName LIKE ? OR receiverPincode LIKE ? OR receiverCity LIKE ? OR reference LIKE ? OR receiverMobile LIKE ?)')
    const like = `%${opts.search.trim()}%`
    params.push(like, like, like, like, like, like)
  }
  const limit = Math.min(Math.max(Number(opts.limit) || 300, 1), 1000)
  return query<any>(
    `SELECT barcode, service, articleType, weight, tariff, reference, receiverName, receiverMobile, receiverCity, receiverState, receiverPincode,
            status, found, delivered, returned, lastEvent, lastEventAt, deliveredAt, trackedAt, trackError, createdBy, createdAt
       FROM india_post_shipments ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY createdAt DESC LIMIT ${limit}`, params)
}

export async function barcodesLeft(service: Service = 'SP'): Promise<number | null> {
  const c = await getBookingConfig(service)
  if (!c.prefix || !c.serialEnd) return null
  await ensureShipmentsTable()
  const rows = await query<{ used: number }>('SELECT COUNT(*) AS used FROM india_post_shipments WHERE prefix = ? AND serial BETWEEN ? AND ?', [c.prefix, c.serialStart, c.serialEnd])
  return Math.max(0, c.serialEnd - c.serialStart + 1 - Number(rows[0]?.used || 0))
}

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const mobile10 = (v: unknown) => digits(v).slice(-10)
// India Post wants 3-80 characters per field.
const text = (v: unknown, fb = '') => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return (s || fb).slice(0, 80) }
const pad3 = (s: string) => (s.length >= 3 ? s : (s + '   ').slice(0, 3))

// Address lines of at most 80 characters, up to three, split on word boundaries.
export function splitAddress(address: unknown): [string, string, string] {
  const words = String(address || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const lines = ['']
  for (const w of words) {
    const cur = lines[lines.length - 1]
    if ((cur + ' ' + w).trim().length <= 80) lines[lines.length - 1] = (cur + ' ' + w).trim()
    else if (lines.length < 3) lines.push(w.slice(0, 80))
  }
  return [lines[0] || '', lines[1] || '', lines[2] || '']
}

/** The article object for the booking API. `input` comes from the Create Shipment form. */
export function buildArticle(input: Record<string, any>, cfg: BookingConfig, barcode: string): Record<string, any> {
  const weight = Math.round(Number(input.weight))
  const isBP = input.product === 'BP'
  const isDoc = !isBP && weight < 500
  const articleType = (isBP && input.articleTypeOverride) || (isBP ? 'BUSINESS_PARCEL' : isDoc ? 'SP_INLAND_DOC' : 'SP_INLAND_PARCEL')
  const [s1, s2, s3] = splitAddress(input.senderAddress ?? cfg.sender.address)
  const [r1, r2, r3] = splitAddress(input.receiverAddress)
  const dim = (v: unknown) => (isDoc ? '' : String(Number(v) || '')) // documents are booked by weight only
  const receiverName = pad3(text(input.receiverName))
  const senderName = pad3(text(input.senderName ?? cfg.sender.name))
  const officeId = digits(input.officeId || cfg.dropoffOfficeId)

  return {
    bulk_customer_id: cfg.customerId, contract_id: cfg.contractId, barcode_no: barcode,
    pickup_or_dropoff: 'DROPOFF', pickup_dropoff_office_id: Number(officeId) || 0,
    article_type: articleType, physical_weight: weight,
    shape_of_article: isDoc ? 'DOC' : (input.shape === 'ROLL' ? 'ROLL' : 'NROL'),
    length: dim(input.length), breadth_diameter: dim(input.breadth), height: dim(input.height),
    priority_flag: '', delivery_instruction: '', delivery_slot: '', instruction_rts: '',
    sender_name: senderName, sender_company: pad3(text(input.senderCompany ?? cfg.sender.company, senderName)),
    sender_add_line_1: s1, sender_add_line_2: s2, sender_add_line_3: s3,
    sender_city: text(input.senderCity ?? cfg.sender.city), sender_state: text(input.senderState ?? cfg.sender.state),
    sender_pincode: digits(input.senderPincode ?? cfg.sender.pincode), sender_emailid: text(input.senderEmail ?? cfg.sender.email),
    sender_alt_contact: '', sender_kyc: '', sender_tax_reference: '',
    receiver_name: receiverName, receiver_company: pad3(text(input.receiverCompany, receiverName)),
    receiver_add_line_1: r1, receiver_add_line_2: r2, receiver_add_line_3: r3,
    receiver_city: text(input.receiverCity), receiver_state: text(input.receiverState),
    receiver_pincode: digits(input.receiverPincode), receiver_emailid: text(input.receiverEmail),
    receiver_alt_contact: '', receiver_kyc: '', receiver_tax_reference: '',
    alt_address_flag: 'FALSE', pickup_address_flag: 'FALSE',
    drop_off_pincode: digits(input.dropoffPincode || input.senderPincode || cfg.sender.pincode),
    sender_mobile_no: mobile10(input.senderMobile ?? cfg.sender.mobile), receiver_mobile_no: mobile10(input.receiverMobile),
    prepayment_code: '', value_of_prepayment: 0,
    codr_cod: Number(input.codAmount) > 0 ? 'COD' : '', value_for_codr_cod: Number(input.codAmount) > 0 ? Number(input.codAmount) : '',
    insurance_type: Number(input.insuranceValue) > 0 ? 'DOP' : '', value_of_insurance: Number(input.insuranceValue) || 0,
    ack: input.ack ? 'TRUE' : 'FALSE', reg: 'FALSE', otp: 'FALSE',
    bulk_reference: text(input.reference),
  }
}

/** Checks what India Post will reject, so the user sees it before a barcode is used. Returns a list of messages. */
export function validateArticle(a: Record<string, any>): string[] {
  const errs: string[] = []
  if (!(a.physical_weight >= 1 && a.physical_weight <= 35000)) errs.push('Weight must be a whole number between 1 and 35000 grams')
  if (a.article_type === 'SP_INLAND_DOC' && a.physical_weight > 500) errs.push('Documents must be under 500 g')
  if (a.article_type !== 'SP_INLAND_DOC') {
    for (const [k, label, min] of [['length', 'Length', 14], ['breadth_diameter', 'Breadth', 9], ['height', 'Height', 1]] as const) {
      const v = Number(a[k])
      if (!(v >= min && v <= 150)) errs.push(`${label} must be between ${min} and 150 cm for parcels`)
    }
  }
  if (!/^\d{8}$/.test(String(a.pickup_dropoff_office_id))) errs.push('Drop-off office id must be exactly 8 digits')
  if (!/^\d{6}$/.test(a.sender_pincode)) errs.push('Sender pincode must be 6 digits')
  if (!/^\d{6}$/.test(a.receiver_pincode)) errs.push('Receiver pincode must be 6 digits')
  if (!/^\d{6}$/.test(a.drop_off_pincode)) errs.push('Drop-off pincode must be 6 digits')
  if (!/^\d{10}$/.test(a.sender_mobile_no)) errs.push('Sender mobile must be 10 digits')
  if (!/^\d{10}$/.test(a.receiver_mobile_no)) errs.push('Receiver mobile must be 10 digits')
  for (const [k, label] of [['receiver_name', 'Receiver name'], ['receiver_add_line_1', 'Receiver address'], ['receiver_city', 'Receiver city'], ['sender_add_line_1', 'Sender address'], ['sender_city', 'Sender city']]) {
    if (String(a[k] || '').trim().length < 3) errs.push(`${label} must be at least 3 characters`)
  }
  return errs
}

export async function createShipment({ actor, input }: { actor: string; input: Record<string, any> }) {
  const service = serviceOf(input.product)
  const missing = await bookingMissingConfig(service)
  if (missing.length) throw new ApiFailure(`India Post booking is not set up. Fill in Courier Settings: ${missing.join(', ')}`, 400)
  await ensureShipmentsTable()
  const cfg = await getBookingConfig(service)

  // Barcodes are handed out one at a time (a MySQL lock), picking the lowest unused serial of our allotted series.
  return withNamedLock('india_post_barcode', 15, async exec => {
    const used = await exec('SELECT serial FROM india_post_shipments WHERE prefix = ? AND serial BETWEEN ? AND ?', [cfg.prefix, cfg.serialStart, cfg.serialEnd])
    const taken = new Set<number>(used.map((r: any) => r.serial))
    const nextFree = (from: number) => { let s = from; while (taken.has(s) && s <= cfg.serialEnd) s++; return s }

    // India Post answers "Duplicate article: Already booked today or yesterday" when a barcode was already booked
    // (the UAT barcode series is shared by every tester). Such a barcode is skipped and the next one is tried;
    // nothing is saved for a skipped barcode, and the number of tries is capped.
    const MAX_TRIES = 10
    let serial = nextFree(cfg.serialStart)
    let ok: any = null
    let json: any = null
    let barcode = ''
    let article: Record<string, any> = {}
    let skipped = 0
    let triedBpAlias = false
    for (;;) {
      if (serial > cfg.serialEnd) {
        throw new ApiFailure(skipped
          ? `Every barcode tried (${skipped}) was already booked at India Post and the rest of the series is used up. Use a different part of the series in Courier Settings.`
          : 'The allotted India Post barcode series is used up. Ask India Post for a new series.', 400)
      }
      barcode = buildBarcode(cfg.prefix, serial)
      article = buildArticle(input, cfg, barcode)
      const problems = validateArticle(article)
      if (problems.length) throw new ApiFailure(problems.join('. '), 400, problems)

      const out = await indiaPostPostJson(`${rootUrl()}/process-articles/${cfg.customerId}`, { articles: [article] })
      json = out.json
      const isDuplicate = (text: string) => /duplicate|already booked/i.test(text)
      // The document lists both "BP" and "BUSINESS_PARCEL" for the Business Parcel article type. If India Post says the
      // contract has no service type for "BUSINESS_PARCEL", try the short name "BP" once for this same barcode.
      const noServiceType = (text: string) => /service_type/i.test(text)
      const bpAlias = (text: string) => service === 'BP' && !triedBpAlias && !input.articleTypeOverride && noServiceType(text)
      if (!out.res.ok || !json?.success) {
        const detail = explainBody(json)
        if (bpAlias(detail)) { triedBpAlias = true; input = { ...input, articleTypeOverride: 'BP' }; continue }
        if (isDuplicate(detail) && skipped < MAX_TRIES - 1) { skipped++; taken.add(serial); serial = nextFree(serial + 1); continue }
        throw new ApiFailure(`India Post booking failed (${out.res.status})${detail ? `: ${detail}` : ''}${isDuplicate(detail) ? ' (tried ' + (skipped + 1) + ' barcodes; try a different part of the series, or change the shipment details)' : ''}`, 502)
      }
      const errored = (json.error_articles || []).find((e: any) => e.barcode_no === barcode)
      if (errored) {
        const why = (errored.errors || []).join('; ')
        if (bpAlias(why)) { triedBpAlias = true; input = { ...input, articleTypeOverride: 'BP' }; continue }
        if (isDuplicate(why) && skipped < MAX_TRIES - 1) { skipped++; taken.add(serial); serial = nextFree(serial + 1); continue }
        throw new ApiFailure(`India Post rejected the shipment: ${why}${isDuplicate(why) ? ' (tried ' + (skipped + 1) + ' barcodes; try a different part of the series, or change the shipment details)' : ''}`, 422, errored.errors)
      }
      ok = (json.valid_articles || []).find((v: any) => v.barcode_no === barcode)
      if (!ok) throw new ApiFailure('India Post did not confirm the shipment. Nothing was saved.', 502)
      break
    }

    await exec(
      `INSERT INTO india_post_shipments
         (barcode, prefix, serial, service, articleType, weight, tariff, bookingRef, reference, receiverName, receiverMobile, receiverCity, receiverState, receiverPincode, article, response, createdBy)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [barcode, cfg.prefix, serial, input.product === 'BP' ? 'BP' : 'SP', article.article_type, article.physical_weight, ok.calculated_tariff ?? null,
        String(json.mail_booking_dom_id || json.batch_id || '').slice(0, 64), article.bulk_reference || null,
        article.receiver_name, article.receiver_mobile_no, article.receiver_city, article.receiver_state, article.receiver_pincode,
        JSON.stringify(article), JSON.stringify(json), actor || null])
    return { barcode, tariff: ok.calculated_tariff ?? null, articleType: article.article_type as string, currency: (ok.currency as string) || 'INR' }
  })
}

const istStamp = (d: Date) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d)
    .reduce((o: Record<string, string>, x) => ({ ...o, [x.type]: x.value }), {})
  return `${p.day}-${p.month}-${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}`
}

/** Address label PDF (Buffer) for a booked shipment. */
export async function fetchLabelPdf(shipment: any): Promise<Buffer> {
  const cfg = await getBookingConfig()
  const a = JSON.parse(shipment.article || '{}')
  const isBP = a.article_type === 'BUSINESS_PARCEL' || a.article_type === 'BP'
  // The label API (revised UAT document) also wants the booking office (name + pincode) and the payment mode.
  // The office is the drop-off office the shipment was booked at; its name comes from India Post's pincode data.
  let officeName = ''
  let officePin = String(a.drop_off_pincode || a.sender_pincode || '')
  try {
    const offices = await searchOffices(officePin)
    const o = offices.find((x: any) => String(x.office_id) === String(a.pickup_dropoff_office_id))
    if (o) { officeName = String(o.office_name || ''); officePin = String(o.pincode || officePin) }
  } catch { /* keep the fallbacks below */ }
  const body = [{
    customer_id: Number(cfg.customerId), destination_pin: a.receiver_pincode,
    booking_datetime: istStamp(new Date(shipment.createdAt)),
    channel_type: 'E', user_type: 'R', barcode_no: shipment.barcode,
    service_type: isBP ? 'BP' : 'SP', booking_type: 'COMMERCIAL',
    article_length: String(a.length || ''), article_breadth: String(a.breadth_diameter || ''), article_height: String(a.height || ''),
    charged_weight: a.physical_weight, physical_weight: a.physical_weight,
    insurance_flag: Number(a.value_of_insurance) > 0, insurance_value: Number(a.value_of_insurance) || 0,
    recipient_name: a.receiver_name, recipient_mobile: a.receiver_mobile_no,
    recipient_addressl1: a.receiver_add_line_1, recipient_addressl2: a.receiver_add_line_2, recipient_addressl3: a.receiver_add_line_3,
    recipient_city: a.receiver_city, recipient_pin: a.receiver_pincode, recipient_state: a.receiver_state,
    sender_name: a.sender_name, sender_mobile: a.sender_mobile_no,
    sender_addressl1: a.sender_add_line_1, sender_addressl2: a.sender_add_line_2, sender_addressl3: a.sender_add_line_3,
    sender_city: a.sender_city, sender_pin: a.sender_pincode, sender_state: a.sender_state,
    transmission_mode: 'S', payment_mode: 'CO', booking_office_name: officeName || 'Booking office', booking_office_pin: officePin,
    size: 'A6', identifier: 'Domestic', priority: false, registered_flag: false,
    bkg_ref_id: shipment.bookingRef || '',
  }]
  const { res, buffer, contentType } = await indiaPostPostRaw(`${v1Url()}/label/create/domestic`, body)
  const isPdf = /pdf/i.test(contentType) || buffer.subarray(0, 4).toString() === '%PDF'
  if (!res.ok || !isPdf) {
    let detail = ''
    try { const j = JSON.parse(buffer.toString('utf8')); detail = explainBody(j) } catch { /* not JSON */ }
    throw new ApiFailure(`India Post label failed (${res.status})${detail ? `: ${detail}` : ''}`, 502)
  }
  return buffer
}
