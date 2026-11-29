'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { EXPENSE_TYPES, getExpenseAmounts, type Expense } from './expense'

const expenseSchema = z.object({
  id: z.uuid(),
  type: z.enum(EXPENSE_TYPES),
  amount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).transform(Number).refine(amount => amount > 0),
  taxable: z.boolean(),
  dueDate: z.union([z.iso.date(), z.literal('')]),
  notes: z.string().trim().max(2000),
})

export async function saveExpense(input: unknown): Promise<{ expense: Expense } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = expenseSchema.safeParse(input)
  if (!parsed.success) return { error: 'راجع نوع المصروف والمبلغ والتاريخ، ثم حاول مرة أخرى.' }

  const { id, type, amount, taxable, dueDate, notes } = parsed.data
  const amounts = getExpenseAmounts(amount, taxable)
  const { data, error } = await admin.from('expenses').insert({
    id,
    tenant_id: tenantId,
    reference_number: `EXP-${id.replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    expense_type: type,
    amount_before_tax: amounts.amount,
    tax_amount: amounts.tax,
    total_amount: amounts.total,
    due_date: dueDate || null,
    status: 'submitted',
    payment_status: 'paid',
    payment_method: 'cash',
    notes: notes || null,
  }).select('*').single()

  if (!error && data) {
    revalidatePath('/dashboard/expenses')
    return { expense: data as Expense }
  }
  if (error?.code === '23505') {
    const { data: existing } = await admin.from('expenses').select('*').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (existing) {
      revalidatePath('/dashboard/expenses')
      return { expense: existing as Expense }
    }
  }
  console.error('Expense save failed', error?.code)
  return { error: 'تعذّر حفظ المصروف. البيانات المدخلة ما زالت في النموذج، حاول مرة أخرى.' }
}
