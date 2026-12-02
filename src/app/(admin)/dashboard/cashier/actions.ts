'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { BOOKABLE_STAFF_FILTER } from '@/lib/staff-jobs'

const saleSchema = z.object({
  id: z.uuid(),
  method: z.enum(['cash', 'card']),
  employeeId: z.guid().nullable(),
  items: z.array(z.object({ serviceId: z.guid(), quantity: z.number().int().min(1).max(100) })).min(1).max(100),
}).refine(sale => new Set(sale.items.map(item => item.serviceId)).size === sale.items.length)

export async function saveCashierSale(input: unknown): Promise<{ ok: true } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = saleSchema.safeParse(input)
  if (!parsed.success) return { error: 'راجعي الخدمات والكميات وطريقة الدفع.' }

  const { id, method, employeeId, items } = parsed.data
  const idempotencyKey = `cashier:${tenantId}:${id}`
  const existing = await admin.from('payments').select('id')
    .eq('tenant_id', tenantId).eq('idempotency_key', idempotencyKey).maybeSingle()
  if (existing.data) return { ok: true }
  if (existing.error) return { error: 'تعذّر التحقق من البيع. حاولي الحفظ مرة أخرى.' }

  const [{ data: services, error: servicesError }, employee] = await Promise.all([
    admin.from('services').select('id, name_ar, price').eq('tenant_id', tenantId)
      .eq('is_active', true).in('id', items.map(item => item.serviceId)),
    employeeId && admin.from('employees').select('id').eq('tenant_id', tenantId)
      .eq('id', employeeId).eq('is_active', true).or(BOOKABLE_STAFF_FILTER).maybeSingle(),
  ])
  if (servicesError || !services || services.length !== items.length || (employeeId && (!employee || !employee.data))) {
    return { error: 'فيه خدمة أو أخصائية غير متاحة. حدّثي الصفحة وراجعي البيع.' }
  }

  const quantities = new Map(items.map(item => [item.serviceId, item.quantity]))
  const lines = services.map(service => ({
    service_id: service.id,
    name: service.name_ar,
    unit_price: Number(service.price),
    quantity: quantities.get(service.id)!,
  }))
  const total = lines.reduce((sum, line) => sum + Math.round(line.unit_price * 100) * line.quantity, 0) / 100
  if (!Number.isFinite(total) || total < 0 || total >= 100_000_000) return { error: 'قيمة البيع غير صالحة.' }

  const { error } = await admin.from('payments').upsert({
    tenant_id: tenantId,
    amount: total,
    currency: 'SAR',
    payment_method: method,
    status: 'paid',
    idempotency_key: idempotencyKey,
    metadata: { source: 'cashier', employee_id: employeeId, items: lines },
  }, { onConflict: 'idempotency_key', ignoreDuplicates: true })

  if (error) {
    console.error('Cashier sale save failed', error.code)
    return { error: 'تعذّر حفظ البيع. حاولي الحفظ مرة أخرى.' }
  }

  revalidatePath('/dashboard/reports', 'layout')
  revalidatePath('/dashboard/payments')
  return { ok: true }
}
