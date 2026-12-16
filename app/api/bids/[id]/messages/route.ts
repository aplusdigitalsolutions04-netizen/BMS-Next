import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getBidMembers } from '@/lib/bidMembers'
import { sendEmailToUsers } from '@/lib/email'
import { requirePerm } from '@/lib/access'
import { getAutomation } from '@/lib/automationSettings'

const who = (req: NextRequest) => ({
  id: req.headers.get('x-user-id') || '',
  name: decodeURIComponent(req.headers.get('x-user-name') || '') || 'User',
})

// GET: the bid's chat (pinned first handled by the client) + the people who are in the bid.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'tab:bid-docs'); if (denied) return denied
    const { id } = await params
    const members = await getBidMembers(id)
    if (!members) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    const meId = req.headers.get('x-user-id')
    // Opening the chat = everything so far has been read (clears the unread badge).
    if (meId) await query(`REPLACE INTO bid_chat_read (userId, bidId, lastReadOn) VALUES (?, ?, NOW())`, [meId, id]).catch(() => {})
    const rows = await query<Record<string, unknown>>(
      `SELECT id, senderId, senderName, message, mentions, isPinned, pinnedBy, createdOn, documentId, documentTitle, issueType
       FROM bid_message WHERE bidId = ? AND isDeleted = 0 ORDER BY createdOn ASC LIMIT 500`, [id]
    )
    const messages = rows.map(r => {
      let mentions: unknown = []
      try { mentions = JSON.parse(String(r.mentions || '[]')) } catch { /* keep [] */ }
      return { ...r, isPinned: !!r.isPinned, mentions }
    })
    return NextResponse.json({ messages, members })
  } catch (e) {
    console.error('GET bid messages error:', e)
    return NextResponse.json({ error: 'Failed to load the chat' }, { status: 500 })
  }
}

// POST: { message, mentions: [userId] }. Tagged people (who must be in the bid) get a notification.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const denied = await requirePerm(req, 'tab:bid-docs'); if (denied) return denied
    const { id } = await params
    const me = who(req)
    if (!me.id) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    const body = await req.json()
    const message = String(body.message || '').trim().slice(0, 2000)
    if (!message) return NextResponse.json({ error: 'Type a message first' }, { status: 400 })

    const members = await getBidMembers(id)
    if (!members) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })

    const wanted: string[] = Array.isArray(body.mentions) ? body.mentions.map(String) : []
    const mentions = members.filter(m => wanted.includes(m.id)).map(m => ({ id: m.id, name: m.name }))

    // Optional: the message is about one document of this bid ("this one is wrong, please fix").
    let documentId: string | null = null, documentTitle: string | null = null
    if (body.documentId) {
      const [d] = await query<{ id: string; title: string }>(
        `SELECT id, title FROM document WHERE id = ? AND bidDocumentId = ? AND isDeleted = 0`, [String(body.documentId), id])
      if (d) { documentId = d.id; documentTitle = String(d.title).slice(0, 500) }
    }
    const issueType = documentId && ['WRONG', 'FIX', 'QUESTION'].includes(String(body.issueType)) ? String(body.issueType) : null

    const msgId = crypto.randomUUID()
    await query(
      `INSERT INTO bid_message (id, bidId, senderId, senderName, message, mentions, documentId, documentTitle, issueType) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [msgId, id, me.id, me.name, message, JSON.stringify(mentions), documentId, documentTitle, issueType]
    )

    const [bid] = await query<{ title: string; gemOrderId: string | null }>(`SELECT title, gemOrderId FROM biddocument WHERE id = ?`, [id])
    const label = bid?.gemOrderId || bid?.title || 'a bid'
    for (const m of mentions.filter(x => x.id !== me.id)) {
      await query(
        `INSERT INTO notification (id, title, message, type, isRead, createdOn, userId, link) VALUES (?, ?, ?, 'info', 0, NOW(), ?, ?)`,
        [crypto.randomUUID(),
         documentTitle ? `${me.name} tagged you on "${documentTitle}"` : `${me.name} tagged you`,
         `On ${label}: ${message.length > 120 ? message.slice(0, 117) + '...' : message}`, m.id, `/bid-docs?bid=${id}&chat=1`]
      ).catch(err => console.error('Mention notification failed:', err))
    }

    // Same message by email to the tagged people (not awaited: a slow mail server must not slow the chat).
    const toMail = mentions.filter(x => x.id !== me.id).map(x => x.id)
    if (toMail.length && (await getAutomation()).chatEmail) {
      void sendEmailToUsers(toMail, documentTitle ? `${me.name} tagged you on "${documentTitle}" (${label})` : `${me.name} tagged you on ${label}`,
        `${me.name} wrote on ${label}${documentTitle ? ` about "${documentTitle}"` : ''}:\n\n${message}\n\nOpen: /bid-docs?bid=${id}&chat=1`)
    }
    await query(`REPLACE INTO bid_chat_read (userId, bidId, lastReadOn) VALUES (?, ?, NOW())`, [me.id, id]).catch(() => {})

    return NextResponse.json({ id: msgId }, { status: 201 })
  } catch (e) {
    console.error('POST bid message error:', e)
    return NextResponse.json({ error: 'Failed to send the message' }, { status: 500 })
  }
}
