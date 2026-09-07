import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ groupCode: string; code: string }> }
) {
  try {
    const { groupCode, code } = await params
    const { value, metadata } = await req.json()

    if (!value) {
      return NextResponse.json({ error: 'value is required' }, { status: 400 })
    }

    // Upsert mastergroup
    const groupExists = await query<Record<string, unknown>>(`SELECT code FROM mastergroup WHERE code = ?`, [groupCode])
    if (groupExists.length === 0) {
      await query(`INSERT INTO mastergroup (code, name) VALUES (?, ?)`, [groupCode, groupCode])
    }

    // Upsert masterdata -- scoped by groupCode too, since the same short `code` can
    // legitimately exist in more than one group and must not overwrite the wrong one.
    const dataExists = await query<Record<string, unknown>>(
      `SELECT code FROM masterdata WHERE code = ? AND groupCode = ?`, [code, groupCode]
    )
    if (dataExists.length === 0) {
      await query(
        `INSERT INTO masterdata (code, groupCode, value, metadata) VALUES (?, ?, ?, ?)`,
        [code, groupCode, value, metadata || null]
      )
    } else {
      await query(
        `UPDATE masterdata SET value=?, metadata=? WHERE code=? AND groupCode=?`,
        [value, metadata || null, code, groupCode]
      )
    }

    const [updated] = await query<Record<string, unknown>>(
      `SELECT * FROM masterdata WHERE code = ? AND groupCode = ?`, [code, groupCode]
    )
    return NextResponse.json(updated)
  } catch {
    return NextResponse.json({ error: 'Failed to update master data' }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ groupCode: string; code: string }> }
) {
  try {
    const { groupCode, code } = await params
    await query(`UPDATE masterdata SET isDeleted = 1, isActive = 0 WHERE code = ? AND groupCode = ?`, [code, groupCode])
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete master data' }, { status: 500 })
  }
}
