import fs from 'fs'
import path from 'path'

export const UPLOADS_DIR = path.join(process.cwd(), 'uploads')

export function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  }
}

export async function saveUploadedFile(
  file: File,
  fieldName: string
): Promise<{ fileName: string; filePath: string; fileSize: number; fileType: string }> {
  ensureUploadsDir()
  const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`
  const ext = path.extname(file.name)
  const saveName = `${fieldName}-${unique}${ext}`
  const savePath = path.join(UPLOADS_DIR, saveName)

  const bytes = await file.arrayBuffer()
  fs.writeFileSync(savePath, Buffer.from(bytes))

  return {
    fileName: file.name,
    filePath: `/uploads/${saveName}`,
    fileSize: file.size,
    fileType: file.type,
  }
}
