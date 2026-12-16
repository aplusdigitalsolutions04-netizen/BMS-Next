import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { callerIsAdmin } from '@/lib/access'
import { getTeam, syncAssignee, notifyUser, bidLabel } from '@/lib/bidTeam'

// POST { note?, toUserId? } -- the active person's part is done. The bid passes to the next person in the team's order,
// or to the waiting member chosen in toUserId. When nobody is left waiting the team is finished and Admins are told.
// Only the person who is active can do this (an Admin can for anyone). App notifications only -- no email.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const meId = req.headers.get('x-user-id') || ''
    const meName = decodeURIComponent(req.headers.get('x-user-name') || '') || 'Someone'
    const body = await req.json().catch(() => ({}))
    const note = String(body.note || '').trim().slice(0, 1000) || null
    const toUserId = body.toUserId ? String(body.toUserId) : null

    const team = await getTeam(id)
    const active = team.find(r => r.status === 'active')
    if (!active) return NextResponse.json({ error: 'Nobody is working on this bid right now.' }, { status: 400 })
    if (active.userId !== meId && !(await callerIsAdmin(req))) {
      return NextResponse.json({ error: 'Only the person who has the bid now can pass it on.' }, { status: 403 })
    }
    const waiting = team.filter(r => r.status === 'waiting')
    const target = toUserId ? waiting.find(r => r.userId === toUserId) : waiting[0]
    if (toUserId && !target) return NextResponse.json({ error: 'That person is not waiting in this bid\'s team.' }, { status: 400 })

    await query(`UPDATE bid_team SET status = 'done', doneOn = NOW(), note = ? WHERE id = ?`, [note, active.id])
    const label = await bidLabel(id)
    if (target) {
      await query(`UPDATE bid_team SET status = 'active', startedOn = NOW(), doneOn = NULL, note = NULL WHERE id = ?`, [target.id])
      await syncAssignee(id)
      await notifyUser(target.userId, `${active.userName} passed a bid to you`, `${label}${note ? `. Note: ${note}` : ''}`, id)
    } else {
      const admins = await query<{ id: string }>(`SELECT id FROM user WHERE roleCode = 'ADMIN' AND isActive = 1 AND isDeleted = 0`)
      for (const a of admins) await notifyUser(a.id, 'Bid team has finished', `Everyone in the team of ${label} has finished their part.${note ? ` Last note: ${note}` : ''}`, id)
    }
    return NextResponse.json({ team: await getTeam(id), finished: !target, passedBy: meName })
  } catch (e) {
    console.error('POST bid team handoff error:', e)
    return NextResponse.json({ error: 'Failed to pass the bid on' }, { status: 500 })
  }
}
