import { NextResponse } from 'next/server'
import { testDriveConnection } from '@/lib/googleDrive'
import { query } from '@/lib/db'

// How many saved files exist only on this server (no Google Drive copy yet).
async function countNotOnDrive(): Promise<number> {
  try {
    const [r] = await query<{ n: number }>(`
      SELECT
        (SELECT COUNT(*) FROM documentmeta dm JOIN document d ON d.id = dm.documentId
          WHERE d.isDeleted = 0 AND dm.filePath IS NOT NULL AND dm.filePath <> ''
            AND NOT EXISTS (SELECT 1 FROM drive_files df WHERE df.filename = SUBSTRING_INDEX(dm.filePath, '/', -1)))
        + (SELECT COUNT(*) FROM biddocument b
          WHERE b.isDeleted = 0 AND b.filePath IS NOT NULL AND b.filePath <> ''
            AND NOT EXISTS (SELECT 1 FROM drive_files df WHERE df.filename = SUBSTRING_INDEX(b.filePath, '/', -1))) AS n`)
    return Number(r?.n || 0)
  } catch { return 0 }
}

// Used by the "Google Drive" settings page to show whether uploads/downloads are currently
// working -- distinct from /api/google-drive/authorize (which actually connects an account).
export async function GET() {
  try {
    const result = await testDriveConnection()
    return NextResponse.json({ connected: true, notOnDrive: await countNotOnDrive(), ...result })
  } catch (error) {
    return NextResponse.json({ connected: false, notOnDrive: await countNotOnDrive(), error: (error as Error).message })
  }
}
