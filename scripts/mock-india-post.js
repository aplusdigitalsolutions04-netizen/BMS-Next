// Fake India Post (CEPT) customer API, for testing the Courier module on your own PC without real credentials.
//
// Run:    node scripts/mock-india-post.js      (keep this window open)
// Then in Courier Settings use:
//   API base URL        http://localhost:4010/beextcustomer/v1
//   Username / Password testuser / testpass
//   Bulk customer ID    1234567890      Contract ID  12345678
//   Barcode prefix      TS              Series       90000001 to 90000010
//   Default drop-off    12345678
// It only works with the dev server on this same PC (npm run dev), not with the deployed site.
//
// What it pretends to do: login, pincode lookup, tariff (always Rs 59), booking, label (a tiny PDF) and tracking.
// Tracking: the 1st "Refresh tracking" shows In transit, the 2nd shows Delivered.
// Use receiver pincode 000000 to see how a rejected booking looks.
const http = require('http')
const PORT = 4010
const tracked = new Map() // barcode -> number of times tracked

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type })
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
}

http.createServer((req, res) => {
  let raw = ''
  req.on('data', c => (raw += c))
  req.on('end', () => {
    const url = new URL(req.url, `http://localhost:${PORT}`)
    const p = url.pathname
    let body = {}
    try { body = raw ? JSON.parse(raw) : {} } catch { /* none */ }
    console.log(req.method, p + url.search)

    if (p === '/beextcustomer/v1/access/login') {
      if (body.username === 'testuser' && body.password === 'testpass') return send(res, 200, { success: true, data: { access_token: 'mock-token', expires_in: 900 } })
      return send(res, 401, { success: false, message: 'Invalid credentials' })
    }
    if (req.headers.authorization !== 'Bearer mock-token') return send(res, 401, { success: false, message: 'Unauthorized' })

    if (p === '/beextcustomer/v1/pincode-search') {
      return send(res, 200, [
        { office_id: 12345678, office_name: 'Mock Head Post Office', delivery_office_flag: true, office_type_code: 'HO', city_name: 'Gurugram', state_name: 'HARYANA' },
        { office_id: 87654321, office_name: 'Mock BPO (not usable)', delivery_office_flag: true, office_type_code: 'BPO', city_name: 'Gurugram', state_name: 'HARYANA' },
      ])
    }
    if (p === '/beextcustomer/v1/speed-post/tariffs' || p === '/beextcustomer/v1/business-parcel-tariff/calculate') {
      return send(res, 200, { success: true, base_tariff: 50, total_tax: 9, vas_charges: 0, final_amount: 59, chargeable_weight: Number(url.searchParams.get('weight')), delivery_type: 'Speed Post (mock)' })
    }
    const m = p.match(/^\/beextcustomer\/process-articles\/(\d+)$/)
    if (m) {
      const art = (body.articles || [])[0]
      if (!art) return send(res, 400, { success: false, message: 'no articles' })
      // testing hook: MOCK_DUPLICATES=QB8000000 makes barcodes starting with it answer "Duplicate article" (like a shared UAT series)
      if (process.env.MOCK_DUPLICATES && art.barcode_no.startsWith(process.env.MOCK_DUPLICATES) && Number(art.barcode_no.slice(process.env.MOCK_DUPLICATES.length, process.env.MOCK_DUPLICATES.length + 1)) <= 3) {
        return send(res, 200, { success: true, valid_articles: [], error_articles: [{ barcode_no: art.barcode_no, errors: ['Duplicate article: Already booked today or yesterday'] }] })
      }
      // testing hook: MOCK_BP_ALIAS=1 makes the contract answer "no service_type defined" for BUSINESS_PARCEL (only "BP" works)
      if (process.env.MOCK_BP_ALIAS && art.article_type === 'BUSINESS_PARCEL') {
        return send(res, 200, { success: true, valid_articles: [], error_articles: [{ barcode_no: art.barcode_no, errors: ['Contract validation failed: Contract ' + art.contract_id + ' has no service_type defined'] }] })
      }
      if (art.receiver_pincode === '000000') return send(res, 200, { success: true, valid_articles: [], error_articles: [{ barcode_no: art.barcode_no, errors: ['Invalid receiver pincode'] }] })
      return send(res, 200, { success: true, mail_booking_dom_id: 'BK' + Date.now(), valid_articles: [{ barcode_no: art.barcode_no, calculated_tariff: 59, currency: 'INR' }], error_articles: [] })
    }
    if (p === '/beextcustomer/v1/tracking/bulk') {
      const data = []
      for (const id of body.bulk || []) {
        const n = (tracked.get(id) || 0) + 1
        tracked.set(id, n)
        const events = [
          { date: '2026-11-20T10:00:00', event: 'Item Booked', office: 'Gurugram HO', remarks: '', rts: false },
          { date: '2026-11-21T09:00:00', event: 'Item Dispatched', office: 'Gurugram Sorting', remarks: '', rts: false },
        ]
        if (n >= 2) events.push({ date: '2026-11-22T12:00:00', event: 'Item Delivered(Addressee)', office: 'Delivery office', remarks: 'Received by owner', rts: false })
        data.push({ booking_details: { article_number: id, booked_on: '2026-11-20' }, tracking_details: events })
      }
      return send(res, 200, { success: true, data })
    }
    if (p === '/beextcustomer/v1/label/create/domestic') {
      const l = (Array.isArray(body) ? body : [])[0] || {}
      const need = ['customer_id', 'channel_type', 'user_type', 'barcode_no', 'service_type', 'booking_type', 'recipient_name', 'recipient_addressl1', 'sender_name', 'transmission_mode', 'payment_mode', 'booking_office_name', 'booking_office_pin', 'size']
      const missing = need.filter(k => l[k] === undefined || l[k] === null || l[k] === '')
      if (missing.length) return send(res, 422, { success: false, message: 'Validation Error', errors: missing.map(k => ({ field: k, msg: k + ' is required' })) })
      return send(res, 200, '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF', 'application/pdf')
    }
    send(res, 404, { success: false, message: 'mock: unknown endpoint ' + p })
  })
}).listen(PORT, () => console.log('Mock India Post running on http://localhost:' + PORT))
