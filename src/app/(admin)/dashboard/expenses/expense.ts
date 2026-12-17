import type { StaffJob } from '@/lib/staff-jobs'

export const EXPENSE_TYPES = ['إيجار', 'رواتب', 'مشتريات', 'تسويق', 'صيانة', 'مرافق', 'سلفة', 'أخرى'] as const
export const RECIPIENT_TYPES = ['مورد', 'موظف'] as const
export const PAYMENT_STATUSES = { paid: 'تم الدفع', unpaid: 'لم يتم الدفع' } as const

type RecipientType = typeof RECIPIENT_TYPES[number]
export type PaymentStatus = keyof typeof PAYMENT_STATUSES
export type ExpenseStaffMember = {
  id: string
  name: string
  job: StaffJob
  active: boolean
}

export type Expense = {
  id: string
  reference_number: string | null
  expense_type: string | null
  total_amount: number
  due_date: string | null
  payment_status: string | null
  notes: string | null
  created_at: string | null
}

type ExpenseDetails = {
  item: string
  recipientType: RecipientType | ''
  recipientName: string
  staffId?: string
  taxDeductible?: boolean
  amountBeforeTax?: number
  taxAmount?: number
}

const DETAILS_PREFIX = 'salon-expense-details:v1:'

// Existing rows used this column for free-text notes. Keep those readable as the expense item.
export function readExpenseDetails(notes: string | null): ExpenseDetails {
  if (notes?.startsWith(DETAILS_PREFIX)) {
    try {
      const value = JSON.parse(notes.slice(DETAILS_PREFIX.length))
      if (typeof value?.item === 'string' && typeof value.recipientName === 'string'
        && (value.recipientType === '' || RECIPIENT_TYPES.some(type => type === value.recipientType))) {
        return value
      }
    } catch {
      // Older text is still readable if it happens to contain the prefix.
    }
  }
  return { item: notes ?? '', recipientType: '', recipientName: '' }
}

export function writeExpenseDetails(details: ExpenseDetails) {
  return details.recipientType ? DETAILS_PREFIX + JSON.stringify(details) : details.item || null
}

