import { NextRequest, NextResponse } from 'next/server'
import { recordTapPayment, retrieveTapCharge } from '@/lib/server/tap-payments'

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const appointmentId = searchParams.get('appt')
  const tapId = searchParams.get('tap_id')

  if (!appointmentId || !tapId) {
    return NextResponse.redirect(new URL('/', req.url))
  }

  // Verify charge status server-side (never trust redirect params alone)
  const tapKey = process.env.TAP_SECRET_KEY
  if (tapKey) {
    try {
      const charge = await retrieveTapCharge(tapId, tapKey)
      if (charge?.metadata?.appointment_id === appointmentId) await recordTapPayment(charge)
    } catch (e) {
      console.error('Tap callback verification failed:', e)
    }
  }

  // Redirect to confirmation page
  return NextResponse.redirect(new URL(`/booking/confirmation/${appointmentId}`, req.url))
}
