// Fields of the India Post part of Courier Settings. Shared by the page (draws the form) and the server
// (validates, and falls back to the old env variable named in `env` when a field is empty in Settings).
export type CourierFieldKind = 'url' | 'pincode' | 'mobile' | 'number' | 'prefix'

export interface CourierField {
  key: string
  label: string
  env: string
  group: 'Account' | 'Booking' | 'Sender (pickup / return address)'
  kind?: CourierFieldKind
  required?: boolean
  secret?: boolean
  wide?: boolean
  hint?: string
}

const SENDER_GROUP = 'Sender (pickup / return address)' as const

export const INDIAPOST_FIELDS: CourierField[] = [
  { key: 'baseUrl', label: 'API base URL', env: 'INDIAPOST_BASE_URL', group: 'Account', kind: 'url', wide: true,
    hint: 'UAT (testing): https://test.cept.gov.in/beextcustomer/v1. Put the production URL here after go-live (production needs this server\'s static IP whitelisted by India Post).' },
  { key: 'username', label: 'Username', env: 'INDIAPOST_USERNAME', group: 'Account', required: true },
  { key: 'password', label: 'Password', env: 'INDIAPOST_PASSWORD', group: 'Account', required: true, secret: true },
  { key: 'customerId', label: 'Bulk customer ID', env: 'INDIAPOST_CUSTOMER_ID', group: 'Booking', required: true, kind: 'number', hint: '10 digits, given by India Post.' },
  { key: 'contractId', label: 'Contract ID', env: 'INDIAPOST_CONTRACT_ID', group: 'Booking', required: true, kind: 'number', hint: '8 digits, given by India Post.' },
  { key: 'barcodePrefix', label: 'Barcode prefix', env: 'INDIAPOST_BARCODE_PREFIX', group: 'Booking', required: true, kind: 'prefix', hint: '2 letters of your allotted series, e.g. ET.' },
  { key: 'barcodeStart', label: 'Barcode series from', env: 'INDIAPOST_BARCODE_START', group: 'Booking', required: true, kind: 'number', hint: 'First 8-digit serial, e.g. 21433001.' },
  { key: 'barcodeEnd', label: 'Barcode series to', env: 'INDIAPOST_BARCODE_END', group: 'Booking', required: true, kind: 'number', hint: 'Last 8-digit serial, e.g. 21434000.' },
  { key: 'dropoffOfficeId', label: 'Default drop-off office ID', env: 'INDIAPOST_DROPOFF_OFFICE_ID', group: 'Booking', kind: 'number', hint: '8 digits. Can be changed per shipment.' },
  { key: 'senderName', label: 'Sender name', env: 'INDIAPOST_SENDER_NAME', group: SENDER_GROUP, required: true },
  { key: 'senderCompany', label: 'Sender company', env: 'INDIAPOST_SENDER_COMPANY', group: SENDER_GROUP },
  { key: 'senderAddress', label: 'Sender address', env: 'INDIAPOST_SENDER_ADDRESS', group: SENDER_GROUP, required: true, wide: true },
  { key: 'senderCity', label: 'City', env: 'INDIAPOST_SENDER_CITY', group: SENDER_GROUP, required: true },
  { key: 'senderState', label: 'State', env: 'INDIAPOST_SENDER_STATE', group: SENDER_GROUP },
  { key: 'senderPincode', label: 'Pincode', env: 'INDIAPOST_SENDER_PINCODE', group: SENDER_GROUP, required: true, kind: 'pincode' },
  { key: 'senderMobile', label: 'Mobile (10 digits)', env: 'INDIAPOST_SENDER_MOBILE', group: SENDER_GROUP, required: true, kind: 'mobile' },
  { key: 'senderEmail', label: 'Email', env: 'INDIAPOST_SENDER_EMAIL', group: SENDER_GROUP },
]

export const DEFAULT_INDIAPOST_BASE_URL = 'https://test.cept.gov.in/beextcustomer/v1'
