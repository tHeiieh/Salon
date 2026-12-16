'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import type { StockItem } from './stock'
import { clearStocktakeSession, isStocktakeUnlocked, unlockStocktakeSession } from './stocktake-session'

const quantity = z.number().min(0).max(1_000_000_000)
const productSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().max(120),
  quantity,
  unit: z.string().trim().min(1).max(30),
  value: quantity,
  alertThreshold: quantity.nullable(),
})
const countSchema = z.object({
  id: z.uuid(),
  expected: quantity.nullable(),
  counted: quantity,
})

export async function saveStockItem(input: unknown): Promise<{ item: StockItem } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = productSchema.safeParse(input)
  if (!parsed.success) return { error: 'راجع اسم المنتج والوحدة والأرقام المدخلة.' }
  const { id, name, category, quantity, unit, value, alertThreshold } = parsed.data
  const { data, error } = await admin.from('stock_items').insert({
    id, tenant_id: tenantId, name, category: category || null, quantity, unit, value,
    alert_threshold: alertThreshold, is_active: true,
  }).select('*').single()
  if (!error && data) {
    revalidatePath('/dashboard/stock')
    return { item: data as StockItem }
  }
  if (error?.code === '23505') {
    const { data: existing } = await admin.from('stock_items').select('*').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (existing) {
      revalidatePath('/dashboard/stock')
      return { item: existing as StockItem }
    }
  }
  console.error('Stock item save failed', error?.code)
  return { error: 'تعذّر حفظ المنتج. حاول مرة أخرى.' }
}

export async function unlockStocktake(code: string): Promise<{ ok: true } | { error: string }> {
  const { user, tenantId } = await getSalonDashboardContext()
  const entered = typeof code === 'string' ? code.trim().replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))) : ''
  if (await unlockStocktakeSession(entered, user.id, tenantId)) return { ok: true }
  return { error: 'رمز الجرد غير صحيح.' }
}

export async function lockStocktake() {
  await getSalonDashboardContext()
  await clearStocktakeSession()
}

export async function saveStockCount(input: unknown): Promise<{ item: StockItem } | { error: string; current?: StockItem; locked?: true }> {
  const { user, tenantId, admin } = await getSalonDashboardContext()
  if (!await isStocktakeUnlocked(user.id, tenantId)) return { error: 'أعد إدخال رمز الجرد لحفظ الكمية.', locked: true }
  const parsed = countSchema.safeParse(input)
  if (!parsed.success) return { error: 'أدخل كمية فعلية صحيحة تساوي صفرًا أو أكثر.' }
  const { id, expected, counted } = parsed.data

  const query = admin.from('stock_items').update({ quantity: counted }).eq('tenant_id', tenantId).eq('id', id)
  const { data, error } = await (expected === null ? query.is('quantity', null) : query.eq('quantity', expected))
    .select('*').maybeSingle()
  if (error) {
    console.error('Stock count save failed', error.code)
    return { error: 'تعذّر حفظ الكمية. حاول مرة أخرى.' }
  }
  if (data) {
    revalidatePath('/dashboard/stock')
    return { item: data as StockItem }
  }

  const { data: current, error: readError } = await admin.from('stock_items').select('*').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
  if (readError) return { error: 'تعذّر التحقق من الكمية الحالية. حاول مرة أخرى.' }
  if (!current) return { error: 'الصنف غير متاح. حدّث الصفحة وحاول مرة أخرى.' }
  if (current.quantity !== null && Number(current.quantity) === counted) return { item: current as StockItem }
  return { error: 'تغيّرت الكمية المسجّلة. راجعها ثم أعد الحفظ.', current: current as StockItem }
}

const billItemSchema = z.object({
  id: z.uuid(),
  quantity: z.number().positive().max(1_000_000),
})
const paymentBillSchema = z.object({
  items: z.array(billItemSchema).min(1),
})

export async function processStockPaymentBill(
  input: unknown
): Promise<{ updatedItems: StockItem[] } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = paymentBillSchema.safeParse(input)
  if (!parsed.success) return { error: 'أضف منتجاً واحداً على الأقل بكمية صحيحة.' }

  const requestedIds = parsed.data.items.map(i => i.id)
  const { data: currentRows, error: readErr } = await admin
    .from('stock_items')
    .select('*')
    .eq('tenant_id', tenantId)
    .in('id', requestedIds)

  if (readErr || !currentRows) {
    return { error: 'تعذّر قراءة المخزون الحالي. حاول مرة أخرى.' }
  }

  const rowMap = new Map(currentRows.map(r => [r.id, r as StockItem]))
  for (const reqItem of parsed.data.items) {
    const row = rowMap.get(reqItem.id)
    if (!row) return { error: 'أحد المنتجات غير موجود في المخزون.' }
    const available = Number(row.quantity ?? 0)
    if (available < reqItem.quantity) {
      return { error: `الكمية المتوفرة من "${row.name}" (${available}) أقل من المطلوب (${reqItem.quantity}).` }
    }
  }

  const updatedItems: StockItem[] = []
  for (const reqItem of parsed.data.items) {
    const row = rowMap.get(reqItem.id)!
    const nextQty = Number(row.quantity ?? 0) - reqItem.quantity
    const { data: updated, error: updateErr } = await admin
      .from('stock_items')
      .update({ quantity: nextQty })
      .eq('tenant_id', tenantId)
      .eq('id', reqItem.id)
      .select('*')
      .single()

    if (updateErr || !updated) {
      return { error: `تعذّر تحديث كمية "${row.name}".` }
    }
    updatedItems.push(updated as StockItem)
  }

  revalidatePath('/dashboard/stock')
  return { updatedItems }
}
