import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function GET() {
  try {
    const rows = await query<Record<string, unknown>>(
      `SELECT id, name, createdBy, createdOn, updatedOn FROM advanced_sheet WHERE isDeleted = 0 ORDER BY updatedOn DESC`
    )
    return NextResponse.json(rows)
  } catch (error) {
    console.error('GET /api/advanced-sheets error:', error)
    return NextResponse.json({ error: 'Failed to fetch advanced sheets' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { name, createdBy } = await req.json()
    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 })
    }

    const id = crypto.randomUUID()
    
    // Default initial empty sheet data for FortuneSheet
    const initialData = [
      {
        name: "Sheet1",
        color: "",
        status: 1,
        order: 0,
        celldata: [],
        row: 36,
        column: 18,
        config: {},
        index: "sheet_01",
      }
    ];

    await query(
      `INSERT INTO advanced_sheet (id, name, data, createdBy, isDeleted) VALUES (?, ?, ?, ?, 0)`,
      [id, String(name).trim(), JSON.stringify(initialData), createdBy || 'System']
    )

    const [sheet] = await query<Record<string, unknown>>(
      `SELECT id, name, data, createdBy, createdOn, updatedOn FROM advanced_sheet WHERE id = ?`,
      [id]
    )
    return NextResponse.json(sheet, { status: 201 })
  } catch (error) {
    console.error('POST /api/advanced-sheets error:', error)
    return NextResponse.json({ error: 'Failed to create advanced sheet' }, { status: 500 })
  }
}
