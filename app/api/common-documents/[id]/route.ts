import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { requirePerm } from '@/lib/access'

// PATCH { title }: rename. Copies already made in bids are separate documents and keep their own title.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'edit'); if (denied) return denied
    const { id } = await params
    const { title } = await req.json().catch(() => ({ title: '' }))
    const t = String(title || '').trim()
    if (!t) return NextResponse.json({ error: 'title is required.' }, { status: 400 })
    await query(`UPDATE common_document SET title = ? WHERE id = ? AND isDeleted = 0`, [t, id])
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('PATCH common document error:', e)
    return NextResponse.json({ error: 'Failed to rename' }, { status: 500 })
  }
}

// DELETE: takes it off the Common Documents list. Copies already placed in bids are not touched.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'delete'); if (denied) return denied
    const { id } = await params
    await query(`UPDATE common_document SET isDeleted = 1 WHERE id = ?`, [id])
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('DELETE common document error:', e)
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 })
  }
}
