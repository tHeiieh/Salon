import { timingSafeEqual, createHmac } from 'node:crypto'
import { z } from 'zod'
import { createServiceRoleClient } from '@/lib/supabase/server'

export const tapChargeId = z.string().regex(/^chg_[A-Za-z0-9_]+$/).max(128)
export const tapChargeSchema = z.object({
  id: tapChargeId,
  status: z.string(),
  amount: z.number().positive().lt(100_000_000),
  currency: z.literal('SAR'),
  live_mode: z.boolean().optional(),
  metadata: z.object({ tenant_id: z.guid(), appointment_id: z.guid() }).optional(),
  reference: z.object({ gateway: z.string().nullish(), payment: z.string().nullish() }).optional(),
  transaction: z.object({ created: z.union([z.string(), z.number()]).optional() }).optional(),
})

type TapCharge = z.infer<typeof tapChargeSchema>

export function isTapSignatureValid(charge: TapCharge, signature: string, secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(signature) || charge.transaction?.created == null) return false
  const fields = [
    ['id', charge.id], ['amount', charge.amount.toFixed(2)], ['currency', charge.currency],
    ['gateway_reference', charge.reference?.gateway ?? ''], ['payment_reference', charge.reference?.payment ?? ''],
    ['status', charge.status], ['created', charge.transaction.created],
  ]
  const expected = createHmac('sha256', secret).update(fields.map(([key, value]) => `x_${key}${value}`).join('')).digest()
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'))
}

export async function retrieveTapCharge(id: string, secret: string) {
  if (!tapChargeId.safeParse(id).success) return null
  const response = await fetch(`https://api.tap.company/v2/charges/${id}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Tap charge lookup failed with HTTP ${response.status}`)
  const result = tapChargeSchema.safeParse(await response.json())
  if (!result.success || result.data.id !== id) return null
  return { ...result.data, live_mode: result.data.live_mode ?? !secret.startsWith('sk_test_') }
}

export async function recordTapPayment(charge: TapCharge) {
  const metadata = charge.metadata
  if (!metadata) return
  const failedStatuses: Record<string, string> = { FAILED: 'failed', DECLINED: 'failed', CANCELLED: 'cancelled' }
  const paymentStatus = charge.status === 'CAPTURED' ? 'paid' : failedStatuses[charge.status]
  if (!paymentStatus) return

  const admin = await createServiceRoleClient()
  const { data: appointment, error: bookingError } = await admin.from('appointments')
    .select('id, final_price').eq('id', metadata.appointment_id).eq('tenant_id', metadata.tenant_id)
    .eq('payment_method', 'online').maybeSingle()
  if (bookingError) throw bookingError
  if (!appointment || Math.round(Number(appointment.final_price) * 100) !== Math.round(charge.amount * 100)) return

  const { error: paymentError } = await admin.from('payments').upsert({
    tenant_id: metadata.tenant_id,
    appointment_id: appointment.id,
    amount: charge.amount,
    currency: charge.currency,
    payment_method: 'online',
    status: paymentStatus,
    tap_charge_id: charge.id,
    idempotency_key: charge.id,
    metadata: { ...(charge.live_mode !== undefined && { live_mode: charge.live_mode }) },
  }, { onConflict: 'idempotency_key', ignoreDuplicates: true })
  if (paymentError) throw paymentError

  if (paymentStatus === 'paid') {
    // A capture can arrive after a previous notification for the same charge.
    const { error: captureError } = await admin.from('payments')
      .update({ status: 'paid', ...(charge.live_mode !== undefined && { metadata: { live_mode: charge.live_mode } }) })
      .eq('tenant_id', metadata.tenant_id).eq('idempotency_key', charge.id).in('status', ['pending', 'failed', 'cancelled'])
    if (captureError) throw captureError
  }

  const update = paymentStatus === 'paid'
    ? { payment_status: 'paid', status: 'confirmed' }
    : { payment_status: 'failed' }
  const { data: updated, error: updateError } = await admin.from('appointments').update(update)
    .eq('tenant_id', metadata.tenant_id).eq('id', appointment.id)
    .eq('status', 'payment_pending').in('payment_status', ['pending', 'failed'])
    .select('id').maybeSingle()
  if (updateError) throw updateError

  if (updated && paymentStatus === 'paid') {
    const { error } = await admin.from('appointment_status_history').insert({
      appointment_id: appointment.id, tenant_id: metadata.tenant_id,
      old_status: 'payment_pending', new_status: 'confirmed', note: `Payment captured: ${charge.id}`,
    })
    if (error) console.error('Tap payment history write failed', error.code)
  }
}
