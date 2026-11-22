import crypto from 'crypto'

// AES-256-GCM for stored courier passwords. The key is CREDENTIALS_ENCRYPTION_KEY (64 hex chars) in .env;
// when that is not set it is derived from JWT_SECRET so the feature still works on an existing deployment.
// Losing / changing the key makes every saved password unreadable (re-enter it in Courier Settings).
//
// Stored format: "v1:<iv hex>:<auth tag hex>:<ciphertext hex>".
function getKey(): Buffer {
  const hex = process.env.CREDENTIALS_ENCRYPTION_KEY
  if (hex && /^[0-9a-fA-F]{64}$/.test(hex)) return Buffer.from(hex, 'hex')
  const jwt = process.env.JWT_SECRET
  if (jwt) return crypto.createHash('sha256').update(`courier-credentials:${jwt}`).digest()
  throw new Error('CREDENTIALS_ENCRYPTION_KEY is not set (64 hex characters). Add it to .env and restart the server.')
}

export function encryptSecret(plain: string | null | undefined): string | null {
  if (plain === null || plain === undefined || plain === '') return null
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv)
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`
}

export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return ''
  const [version, ivHex, tagHex, dataHex] = String(stored).split(':')
  if (version !== 'v1' || !ivHex || !tagHex || !dataHex) throw new Error('Unrecognised encrypted value format.')
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8')
}
