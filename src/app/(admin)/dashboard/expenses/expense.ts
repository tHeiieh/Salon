import { VAT_RATE } from '@/lib/utils'

export const EXPENSE_TYPES = ['إيجار', 'رواتب', 'مشتريات', 'تسويق', 'صيانة', 'مرافق', 'ضرائب', 'أخرى'] as const

export type Expense = {
  id: string
  reference_number: string | null
  expense_type: string | null
  amount_before_tax: number
  tax_amount: number
  total_amount: number
  due_date: string | null
  payment_status: string | null
  notes: string | null
  created_at: string | null
}

export function getExpenseAmounts(amount: number, taxable: boolean) {
  const cents = Math.round(amount * 100)
  const taxCents = taxable ? Math.round(cents * (VAT_RATE * 100) / 100) : 0
  return { amount: cents / 100, tax: taxCents / 100, total: (cents + taxCents) / 100 }
}
