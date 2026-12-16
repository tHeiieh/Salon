import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

export interface SalovixUser {
  id: string
  name: string
  phone: string
  email: string
  password: string
  createdAt: string
}

const DB_PATH = path.join(process.cwd(), '.salovix-users.json')

function readUsers(): SalovixUser[] {
  try {
    if (!fs.existsSync(DB_PATH)) return []
    const raw = fs.readFileSync(DB_PATH, 'utf-8')
    return JSON.parse(raw) as SalovixUser[]
  } catch {
    return []
  }
}

function writeUsers(users: SalovixUser[]) {
  fs.writeFileSync(DB_PATH, JSON.stringify(users, null, 2), 'utf-8')
}

export async function GET() {
  const users = readUsers().map(({ password: _p, ...rest }) => rest)
  return NextResponse.json({ users })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, name, phone, email, password } = body

    const users = readUsers()

    if (action === 'signin') {
      const found = users.find(
        u => (u.email.toLowerCase() === String(email || '').toLowerCase() || u.phone === phone) && u.password === password
      )
      if (!found) {
        return NextResponse.json({ error: 'بيانات الدخول غير صحيحة' }, { status: 401 })
      }
      const { password: _p, ...safeUser } = found
      return NextResponse.json({ user: safeUser })
    }

    // Default: signup
    if (!name || !phone || !email || !password) {
      return NextResponse.json({ error: 'جميع الحقول مطلوبة' }, { status: 400 })
    }
    if (users.some(u => u.email.toLowerCase() === String(email).toLowerCase())) {
      return NextResponse.json({ error: 'البريد الإلكتروني مسجل مسبقاً' }, { status: 409 })
    }

    const newUser: SalovixUser = {
      id: `usr_${Date.now()}`,
      name: String(name).trim(),
      phone: String(phone).trim(),
      email: String(email).trim().toLowerCase(),
      password: String(password),
      createdAt: new Date().toISOString(),
    }

    users.unshift(newUser)
    writeUsers(users)

    const { password: _p, ...safeUser } = newUser
    return NextResponse.json({ user: safeUser }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'حدث خطأ في الخادم' }, { status: 500 })
  }
}

