'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { EXPENSE_TYPES, RECIPIENT_TYPES, writeExpenseDetails, type Expense } from './expense'
import { loadExpenseStaff } from './staff'

const paymentStatus = z.enum(['paid', 'unpaid'])

const expenseSchema = z.object({
  id: z.uuid(),
  type: z.enum(EXPENSE_TYPES),
  amount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).transform(Number).refine(amount => amount > 0),
  paymentStatus,
  dueDate: z.union([z.iso.date(), z.literal('')]),
  item: z.string().trim().max(2000),
  recipientType: z.union([z.enum(RECIPIENT_TYPES), z.literal('')]),
  recipientName: z.string().trim().max(160),
  staffId: z.string().max(48),
}).refine(value => {
  if (value.recipientType === 'موظف') return Boolean(value.staffId) && !value.recipientName
  if (value.recipientType === 'مورد') return Boolean(value.recipientName) && !value.staffId
  return value.type !== 'سلفة' && !value.recipientName && !value.staffId
})

export async function saveExpense(input: unknown): Promise<{ expense: Expense } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = expenseSchema.safeParse(input)
  if (!parsed.success) return { error: 'راجع المبلغ والحالة وبيانات الجهة. عند تسجيل سلفة، اختر الموظف من القائمة أو اكتب اسم المورد.' }

  const { id, type, amount, paymentStatus, dueDate, item, recipientType, staffId } = parsed.data
  let recipientName = parsed.data.recipientName
  if (recipientType === 'موظف') {
    try {
      const member = (await loadExpenseStaff(admin, tenantId)).find(person => person.id === staffId)
      if (!member) return { error: 'الموظف المختار غير موجود في فريق الصالون. حدّث الصفحة واختر الموظف مرة أخرى.' }
      recipientName = member.name
    } catch (error) {
      console.error('Expense staff validation failed', error)
      return { error: 'تعذّر التحقق من الموظف المختار. حاول مرة أخرى.' }
    }
  }
  const { data, error } = await admin.from('expenses').insert({
    id,
    tenant_id: tenantId,
    reference_number: `EXP-${id.replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    expense_type: type,
    amount_before_tax: amount,
    tax_amount: 0,
    total_amount: amount,
    due_date: dueDate || null,
    status: 'submitted',
    payment_status: paymentStatus,
    payment_method: 'cash',
    notes: writeExpenseDetails({ item, recipientType, recipientName, staffId: staffId || undefined }),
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

export async function updateExpensePayment(input: unknown): Promise<{ expense: Expense } | { error: string }> {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = z.object({ id: z.uuid(), paymentStatus }).safeParse(input)
  if (!parsed.success) return { error: 'اختر حالة دفع صحيحة.' }
  const { data, error } = await admin.from('expenses')
    .update({ payment_status: parsed.data.paymentStatus })
    .eq('tenant_id', tenantId).eq('id', parsed.data.id).select('*').maybeSingle()
  if (error || !data) {
    console.error('Expense payment update failed', error?.code)
    return { error: 'تعذّر حفظ حالة الدفع. حاول مرة أخرى.' }
  }
  revalidatePath('/dashboard/expenses')
  return { expense: data as Expense }
}
