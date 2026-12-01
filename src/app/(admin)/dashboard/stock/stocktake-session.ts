import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const COOKIE_NAME = 'salon-stocktake'
const COOKIE_PATH = '/dashboard/stock'
const SESSION_SECONDS = 15 * 60

function signature(value: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('salon-stocktake-v1:')
    .update(value)
    .digest()
}

function pin() {
  return process.env.STOCKTAKE_PIN || '123'
}

function sessionSignature(userId: string, tenantId: string, until: string) {
  return signature(JSON.stringify([userId, tenantId, until, pin()]))
}

export async function unlockStocktakeSession(input: string, userId: string, tenantId: string) {
  if (input.length > 32 || !timingSafeEqual(signature(input), signature(pin()))) return false
  const until = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS)
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, until + '.' + sessionSignature(userId, tenantId, until).toString('hex'), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production',
    path: COOKIE_PATH, maxAge: SESSION_SECONDS,
  })
  return true
}

export async function isStocktakeUnlocked(userId: string, tenantId: string) {
  const value = (await cookies()).get(COOKIE_NAME)?.value
  if (!value || !/^\d{10}\.[a-f0-9]{64}$/.test(value)) return false
  const [until, token] = value.split('.')
  if (Number(until) <= Math.floor(Date.now() / 1000)) return false
  return timingSafeEqual(Buffer.from(token, 'hex'), sessionSignature(userId, tenantId, until))
}

export async function clearStocktakeSession() {
  (await cookies()).set(COOKIE_NAME, '', { path: COOKIE_PATH, maxAge: 0,
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' })
}
