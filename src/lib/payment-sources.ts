export const paymentSources = {
  cashier: 'نقاط البيع',
  online: 'الدفع الإلكتروني',
  other: 'أخرى',
} as const

export const paymentMethods: Record<string, string> = {
  cash: 'نقدًا',
  card: 'بطاقة / مدى',
  online: 'أونلاين',
  deposit: 'عربون',
}

export const paymentStatuses = {
  paid: 'تم الدفع',
  pending: 'قيد الانتظار',
  failed: 'فشلت',
  refunded: 'مستردّة',
  cancelled: 'ملغاة',
} as const

export function getPaymentSource(payment: { payment_method: string; tap_charge_id: string | null; metadata: unknown }): keyof typeof paymentSources {
  const metadata = payment.metadata as { source?: string } | null
  if (metadata?.source === 'cashier') return 'cashier'
  if (payment.tap_charge_id || payment.payment_method === 'online') return 'online'
  return 'other'
}

export function isTestPayment(metadata: unknown) {
  return (metadata as { live_mode?: boolean } | null)?.live_mode === false
}
