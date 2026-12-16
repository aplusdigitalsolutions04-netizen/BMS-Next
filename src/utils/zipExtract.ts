import toast from 'react-hot-toast'

// Opens ZIP files picked in an upload box and returns every file inside them, so each one becomes its own document.
// Nothing is filtered out by type, size or count. The only entries left out are folders themselves and the junk
// "__MACOSX/" resource-fork files that Mac adds to a ZIP (they are not real documents).
const MIME: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv',
  zip: 'application/zip', html: 'text/html', htm: 'text/html',
}

export async function expandZips(files: File[]): Promise<File[]> {
  const out: File[] = []
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) { out.push(f); continue }
    try {
      const { unzipSync } = await import('fflate')
      const entries = unzipSync(new Uint8Array(await f.arrayBuffer()), {
        filter: info => !!(info.name.split('/').pop()) && !info.name.endsWith('/') && !info.name.startsWith('__MACOSX/'),
      })
      const used = new Set<string>()
      let added = 0
      for (const [path, data] of Object.entries(entries)) {
        let base = path.split('/').pop() as string
        if (used.has(base.toLowerCase())) {             // same name in two folders of the ZIP
          const dot = base.lastIndexOf('.')
          const stem = dot > 0 ? base.slice(0, dot) : base, ext = dot > 0 ? base.slice(dot) : ''
          let i = 2, next = ''
          do { next = `${stem} (${i++})${ext}` } while (used.has(next.toLowerCase()))
          base = next
        }
        used.add(base.toLowerCase())
        const ext = (base.split('.').pop() || '').toLowerCase()
        out.push(new File([data as BlobPart], base, { type: MIME[ext] || 'application/octet-stream' }))
        added++
      }
      toast(added ? `"${f.name}" opened: ${added} file${added > 1 ? 's' : ''} added.` : `"${f.name}" is empty.`, { icon: added ? '📦' : '⚠️', duration: 6000 })
    } catch {
      toast.error(`Could not open "${f.name}" (damaged or password-protected). Added as one file.`)
      out.push(f)
    }
  }
  return out
}
