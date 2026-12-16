import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { query } from '@/lib/db'
import { callerIsAdmin } from '@/lib/access'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    // An Admin can edit anyone. Everyone else can edit only their own name, email, password and photo --
    // never their role, username, firm access or permissions (otherwise anyone could make themselves Admin).
    const admin = await callerIsAdmin(req)
    if (!admin && req.headers.get('x-user-id') !== id) return NextResponse.json({ error: 'Only an Admin can edit other users.' }, { status: 403 })
    const { fullName, email, password, avatar } = body
    const { username: rawUsername, roleCode, globalAccess, firmAccess, customPermissions } = admin ? body : ({} as typeof body)

    // Username can be changed. It must be non-empty and not used by anyone else (it is what people log in with).
    const username = typeof rawUsername === 'string' ? rawUsername.trim() : undefined
    if (username !== undefined) {
      if (!username) return NextResponse.json({ error: 'Username cannot be empty' }, { status: 400 })
      if (/\s/.test(username)) return NextResponse.json({ error: 'Username cannot contain spaces' }, { status: 400 })
      const nameConflict = await query<Record<string, unknown>>(
        `SELECT id FROM user WHERE username = ? AND id != ?`,
        [username, id]
      )
      if (nameConflict.length > 0) {
        return NextResponse.json({ error: 'This username is already taken' }, { status: 409 })
      }
    }

    // Check email uniqueness
    if (email) {
      const emailConflict = await query<Record<string, unknown>>(
        `SELECT id FROM user WHERE email = ? AND id != ?`,
        [email, id]
      )
      if (emailConflict.length > 0) {
        return NextResponse.json({ error: 'This email is already in use' }, { status: 409 })
      }
    }

    // Check role exists
    if (roleCode) {
      const roleExists = await query<Record<string, unknown>>(`SELECT code FROM masterdata WHERE code = ?`, [roleCode])
      if (roleExists.length === 0) {
        return NextResponse.json({ error: 'Selected role does not exist' }, { status: 400 })
      }
    }

    // Build update -- only touch fields that were actually sent, so a partial payload
    // (e.g. just a password or avatar change) can never null out the others.
    const setParts: string[] = []
    const setValues: unknown[] = []
    if (username !== undefined) { setParts.push('username=?'); setValues.push(username) }
    if (fullName !== undefined) { setParts.push('fullName=?'); setValues.push(fullName) }
    if (email !== undefined) { setParts.push('email=?'); setValues.push(email) }
    if (roleCode !== undefined) { setParts.push('roleCode=?'); setValues.push(roleCode) }

    if (password) {
      setParts.push('password=?')
      setValues.push(await bcrypt.hash(password, 10))
    }
    if (avatar !== undefined) {
      setParts.push('avatar=?')
      setValues.push(avatar)
    }

    const isGlobal = globalAccess !== undefined ? globalAccess !== false : undefined
    const customPermsJson = Array.isArray(customPermissions) && customPermissions.length > 0
      ? JSON.stringify(customPermissions) : null

    if (isGlobal !== undefined) {
      const firmAccessJson = !isGlobal && firmAccess ? JSON.stringify(firmAccess) : null
      setParts.push('globalAccess=?', 'firmAccess=?', 'customPermissions=?')
      setValues.push(isGlobal ? 1 : 0, firmAccessJson, customPermsJson)
    } else if (customPermissions !== undefined) {
      setParts.push('customPermissions=?')
      setValues.push(customPermsJson)
    }

    if (setParts.length > 0) {
      setValues.push(id)
      await query(`UPDATE user SET ${setParts.join(', ')} WHERE id=?`, setValues)
    }

    const [userRow] = await query<Record<string, unknown>>(
      `SELECT u.id, u.username, u.fullName, u.email, u.roleCode, u.isActive, u.lastLogin, u.avatar,
              u.globalAccess, u.firmAccess, u.customPermissions,
              md.code AS role_code, md.value AS role_value, md.groupCode AS role_groupCode
       FROM user u LEFT JOIN masterdata md ON u.roleCode = md.code WHERE u.id = ?`,
      [id]
    )

    return NextResponse.json({
      id: userRow.id,
      username: userRow.username,
      fullName: userRow.fullName,
      email: userRow.email,
      roleCode: userRow.roleCode,
      isActive: !!userRow.isActive,
      lastLogin: userRow.lastLogin,
      avatar: userRow.avatar,
      role: userRow.role_code ? { code: userRow.role_code, value: userRow.role_value, groupCode: userRow.role_groupCode } : null,
      globalAccess: (userRow.globalAccess as number) !== 0,
      firmAccess: userRow.firmAccess ?? null,
      customPermissions: userRow.customPermissions ?? null,
    })
  } catch (error) {
    console.error('Update user error:', error)
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!(await callerIsAdmin(req))) return NextResponse.json({ error: 'Only an Admin can delete users.' }, { status: 403 })
    await query(`UPDATE user SET isDeleted = 1 WHERE id = ?`, [id])
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 })
  }
}
