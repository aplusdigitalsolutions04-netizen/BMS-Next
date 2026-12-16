import axios from 'axios'

function filenameFromDisposition(header: string | undefined): string | null {
  if (!header) return null
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (star) {
    try { return decodeURIComponent(star[1]) } catch { /* fall through */ }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1] : null
}

// A plain window.open()/<a href> to a protected /api route can't send the Authorization
// header, so middleware answers 401. Fetching through axios (which carries the Bearer token)
// and saving the blob works for both /api/... and /uploads/... URLs.
export async function downloadFile(url: string, fallbackName = 'download'): Promise<void> {
  const res = await axios.get(url, { responseType: 'blob' })
  const name = filenameFromDisposition(res.headers['content-disposition'] as string | undefined) || fallbackName
  const objectUrl = URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
}

const PREVIEW_TYPES: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', txt: 'text/plain', html: 'text/html', htm: 'text/html',
}

export function canPreview(nameOrUrl: string | null | undefined): boolean {
  const ext = String(nameOrUrl || '').split('?')[0].split('.').pop()?.toLowerCase() || ''
  return ext in PREVIEW_TYPES
}

// Opens a file in a new tab so it is only VIEWED (never saved): the bytes are fetched, given the right
// content type from the file's extension and shown from a blob URL. Word/Excel/PowerPoint/ZIP files cannot be
// shown by a browser, so for those the user is told to use Download instead.
export async function previewFile(url: string, fileName?: string | null): Promise<void> {
  const ext = String(fileName || url).split('?')[0].split('.').pop()?.toLowerCase() || ''
  const type = PREVIEW_TYPES[ext]
  if (!type) throw new Error(`A .${ext || 'this'} file cannot be previewed in the browser - use Download instead.`)
  const win = window.open('', '_blank')            // opened first so the popup blocker allows it
  try {
    const res = await axios.get(url, { responseType: 'blob' })
    const blobUrl = URL.createObjectURL(new Blob([res.data as Blob], { type }))
    if (win) win.location.href = blobUrl
    else window.open(blobUrl, '_blank')
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120_000)
  } catch (e) {
    win?.close()
    throw e
  }
}
