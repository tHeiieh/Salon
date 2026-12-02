import { NextRequest, NextResponse } from 'next/server'
import { isTapSignatureValid, recordTapPayment, retrieveTapCharge, tapChargeSchema } from '@/lib/server/tap-payments'

export async function POST(req: NextRequest) {
  const secret = process.env.TAP_SECRET_KEY
  if (!secret) return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 })

  const event = tapChargeSchema.safeParse(await req.json().catch(() => null))
  if (!event.success) return NextResponse.json({ error: 'Invalid charge' }, { status: 400 })
  if (!isTapSignatureValid(event.data, req.headers.get('hashstring') ?? '', secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  try {
    const charge = await retrieveTapCharge(event.data.id, secret)
    if (charge) await recordTapPayment(charge)
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Tap webhook processing failed', error)
    return NextResponse.json({ error: 'Payment could not be recorded' }, { status: 503 })
  }
}
