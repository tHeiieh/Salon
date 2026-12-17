'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { calculateVAT } from '@/lib/utils'
import { writeExpenseDetails, type Expense } from '../expenses/expense'
import type { StockItem } from './stock'
import { clearStocktakeSession, isStocktakeUnlocked, unlockStocktakeSession } from './stocktake-session'

const money = (value: number) => Math.round(value * 100) / 100
const quantityOf = (item: StockItem) => Number(item.quantity ?? 0)

type PurchaseTotals = { amountBeforeTax: number; taxAmount: number; totalAmount: number }

async function insertPurchaseExpense(
  admin: Awaited<ReturnType<typeof getSalonDashboardContext>>['admin'],
  tenantId: string,
  lineItems: string[],
  totals: PurchaseTotals,
): Promise<{ expense: Expense } | { error: string }> {
  const expenseId = crypto.randomUUID()
  const { data, error } = await admin
    .from('expenses')
    .insert({
      id: expenseId,
      tenant_id: tenantId,
      reference_number: `PUR-${expenseId.replaceAll('-', '').slice(0, 12).toUpperCase()}`,
      expense_type: 'مشتريات',
      amount_before_tax: totals.amountBeforeTax,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      due_date: null,
      status: 'submitted',
      payment_status: 'paid',
      payment_method: 'cash',
      notes: writeExpenseDetails({
        item: `${lineItems.join('، ')} | ضريبة قابلة للخصم: نعم | قبل الضريبة: ${totals.amountBeforeTax} | ضريبة القيمة المضافة: ${totals.taxAmount} | الإجمالي: ${totals.totalAmount}`,
        recipientType: 'مورد',
        recipientName: 'فاتورة مورد',
        taxDeductible: true,
        amountBeforeTax: totals.amountBeforeTax,
        taxAmount: totals.taxAmount,
      }),
    })
    .select('*')
    .single()

  if (error || !data) return { error: error?.message ?? 'تعذّر حفظ المصروف.' }
  return { expense: data as Expense }
}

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

export async function saveStockItem(input: unknown): Promise<{
  item: StockItem
  expense?: Expense
  totals: PurchaseTotals
} | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = productSchema.safeParse(input)
  if (!parsed.success) return { error: 'راجع اسم المنتج والوحدة والأرقام المدخلة.' }
  const { id, name, category, quantity, unit, value, alertThreshold } = parsed.data
  const amountBeforeTax = money(value * quantity)
  const taxAmount = calculateVAT(amountBeforeTax)
  const totals: PurchaseTotals = {
    amountBeforeTax,
    taxAmount,
    totalAmount: money(amountBeforeTax + taxAmount),
  }

  const { data, error } = await admin.from('stock_items').insert({
    id, tenant_id: tenantId, name, category: category || null, quantity, unit, value,
    alert_threshold: alertThreshold, is_active: true,
  }).select('*').single()
  if (!error && data) {
    const expenseResult = await insertPurchaseExpense(admin, tenantId, [`${name} × ${quantity}`], totals)
    if ('error' in expenseResult) {
      console.error('Product purchase expense save failed', expenseResult.error)
      return { error: 'تم حفظ المنتج، لكن تعذّر تسجيل المصروف. راجع المصروفات وحاول مرة أخرى.' }
    }
    revalidatePath('/dashboard/stock')
    revalidatePath('/dashboard/expenses')
    return { item: data as StockItem, expense: expenseResult.expense, totals }
  }
  if (error?.code === '23505') {
    const { data: existing } = await admin.from('stock_items').select('*').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (existing) {
      revalidatePath('/dashboard/stock')
      return { item: existing as StockItem, totals }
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
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(160).optional(),
  price: z.number().positive().max(1_000_000).optional(),
  quantity: z.number().positive().max(1_000_000),
  unit: z.string().trim().min(1).max(30).optional(),
}).refine(item => Boolean(item.id) || (Boolean(item.name) && item.price !== undefined), {
  message: 'كل سطر يحتاج منتجاً موجوداً أو اسم منتج جديد وسعره.',
})
const paymentBillSchema = z.object({
  items: z.array(billItemSchema).min(1),
})

export async function processStockPaymentBill(
  input: unknown
): Promise<{
  updatedItems: StockItem[]
  expense: Expense
  totals: { amountBeforeTax: number; taxAmount: number; totalAmount: number }
} | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = paymentBillSchema.safeParse(input)
  if (!parsed.success) return { error: 'أضف منتجاً واحداً على الأقل بكمية وسعر صحيحين.' }

  const requestedIds = parsed.data.items.flatMap(item => item.id ? [item.id] : [])
  let currentRows: StockItem[] = []
  if (requestedIds.length > 0) {
    const { data, error } = await admin
      .from('stock_items')
      .select('*')
      .eq('tenant_id', tenantId)
      .in('id', requestedIds)
    if (error || !data) return { error: 'تعذّر قراءة المخزون الحالي. حاول مرة أخرى.' }
    currentRows = data as StockItem[]
  }

  const rowMap = new Map(currentRows.map(row => [row.id, row]))
  const lineItems: string[] = []
  const updatedItems: StockItem[] = []
  let amountBeforeTax = 0

  for (const item of parsed.data.items) {
    if (item.id) {
      const row = rowMap.get(item.id)
      if (!row) return { error: 'أحد المنتجات غير موجود في المخزون.' }
      const unitPrice = Number(row.value ?? 0)
      amountBeforeTax = money(amountBeforeTax + unitPrice * item.quantity)
      lineItems.push(`${row.name} × ${item.quantity}`)

      const { data: updated, error: updateErr } = await admin
        .from('stock_items')
        .update({ quantity: money(quantityOf(row) + item.quantity) })
        .eq('tenant_id', tenantId)
        .eq('id', item.id)
        .select('*')
        .single()
      if (updateErr || !updated) return { error: `تعذّر تحديث كمية "${row.name}".` }
      updatedItems.push(updated as StockItem)
      continue
    }

    const unitPrice = item.price!
    amountBeforeTax = money(amountBeforeTax + unitPrice * item.quantity)
    lineItems.push(`${item.name!} × ${item.quantity}`)
    const { data: created, error: insertErr } = await admin
      .from('stock_items')
      .insert({
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        name: item.name!,
        category: null,
        quantity: money(item.quantity),
        unit: item.unit || 'قطعة',
        value: unitPrice,
        alert_threshold: null,
        is_active: true,
      })
      .select('*')
      .single()
    if (insertErr || !created) return { error: `تعذّر إضافة المنتج "${item.name!}".` }
    updatedItems.push(created as StockItem)
  }

  const taxAmount = calculateVAT(amountBeforeTax)
  const totals: PurchaseTotals = {
    amountBeforeTax,
    taxAmount,
    totalAmount: money(amountBeforeTax + taxAmount),
  }
  const expenseResult = await insertPurchaseExpense(admin, tenantId, lineItems, totals)
  if ('error' in expenseResult) {
    console.error('Purchase expense save failed', expenseResult.error)
    return { error: 'تم تحديث المخزون، لكن تعذّر حفظ المصروف. راجع المصروفات وحاول مرة أخرى.' }
  }

  revalidatePath('/dashboard/stock')
  revalidatePath('/dashboard/expenses')
  return { updatedItems, expense: expenseResult.expense, totals }
}
