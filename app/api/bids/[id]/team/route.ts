import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { userHasPerm } from '@/lib/access'
import { getTeam, syncAssignee, notifyUser, bidLabel } from '@/lib/bidTeam'

async function canManage(req: NextRequest): Promise<boolean> {
  const uid = req.headers.get('x-user-id')
  if (await userHasPerm(uid, 'show:assign-column')) return true
  const r = await query<{ roleCode: string }>(`SELECT roleCode FROM user WHERE id = ? AND isDeleted = 0 AND isActive = 1`, [uid || ''])
  return r[0]?.roleCode === 'MANAGER'
}

// GET: the bid's team in working order.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    return NextResponse.json({ team: await getTeam(id) })
  } catch (e) {
    console.error('GET bid team error:', e)
    return NextResponse.json({ error: 'Failed to load the team' }, { status: 500 })
  }
}

// PUT { userIds: [...] } -- the team in working order. People already in it keep their status; new people wait; removed
// people go. If nobody is active (a new team, or everyone had finished) the first waiting person becomes active.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await canManage(req))) return NextResponse.json({ error: 'You cannot change the team of a bid.' }, { status: 403 })
    const { id } = await params
    const body = await req.json()
    const ids: string[] = Array.isArray(body.userIds) ? Array.from(new Set(body.userIds.map(String))) : []
    const bid = await query<{ id: string }>(`SELECT id FROM biddocument WHERE id = ? AND isDeleted = 0`, [id])
    if (!bid.length) return NextResponse.json({ error: 'Bid not found' }, { status: 404 })
    const users = ids.length
      ? await query<{ id: string; fullName: string; username: string }>(`SELECT id, fullName, username FROM user WHERE isActive = 1 AND isDeleted = 0 AND id IN (${ids.map(() => '?').join(',')})`, ids)
      : []
    const byId = new Map(users.map(u => [u.id, u.fullName || u.username]))
    const valid = ids.filter(i => byId.has(i))

    const before = await getTeam(id)
    const had = new Map(before.map(r => [r.userId, r]))
    if (valid.length) await query(`DELETE FROM bid_team WHERE bidId = ? AND userId NOT IN (${valid.map(() => '?').join(',')})`, [id, ...valid])
    else await query(`DELETE FROM bid_team WHERE bidId = ?`, [id])
    for (let i = 0; i < valid.length; i++) {
      if (had.has(valid[i])) await query(`UPDATE bid_team SET position = ?, userName = ? WHERE bidId = ? AND userId = ?`, [i, byId.get(valid[i]), id, valid[i]])
      else await query(`INSERT INTO bid_team (id, bidId, userId, userName, position, status) VALUES (?, ?, ?, ?, ?, 'waiting')`, [crypto.randomUUID(), id, valid[i], byId.get(valid[i]), i])
    }
    let team = await getTeam(id)
    let newlyActive: string | null = null
    if (team.length && !team.some(r => r.status === 'active')) {
      const first = team.find(r => r.status === 'waiting')
      if (first) {
        await query(`UPDATE bid_team SET status = 'active', startedOn = NOW() WHERE id = ?`, [first.id])
        newlyActive = first.userId
      }
    }
    await syncAssignee(id)
    if (newlyActive && newlyActive !== req.headers.get('x-user-id')) {
      await notifyUser(newlyActive, 'A bid is assigned to you', `${await bidLabel(id)} is now with you.`, id)
    }
    team = await getTeam(id)
    return NextResponse.json({ team })
  } catch (e) {
    console.error('PUT bid team error:', e)
    return NextResponse.json({ error: 'Failed to save the team' }, { status: 500 })
  }
}
