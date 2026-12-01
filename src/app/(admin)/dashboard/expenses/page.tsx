import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { ExpensesClient } from './ExpensesClient'
import type { Expense, ExpenseStaffMember } from './expense'
import { loadExpenseStaff } from './staff'

export default async function ExpensesPage() {
  const { tenantId, admin } = await getSalonDashboardContext()
  const staffResult = loadExpenseStaff(admin, tenantId)
    .then(staff => ({ staff, staffLoadFailed: false }))
    .catch((error: unknown) => {
      console.error('Expense staff load failed', error)
      return { staff: [] as ExpenseStaffMember[], staffLoadFailed: true }
    })

  const expenses: Expense[] = []
  const batchSize = 500
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await admin.from('expenses')
      .select('id,reference_number,expense_type,total_amount,due_date,payment_status,notes,created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false }).order('id')
      .range(offset, offset + batchSize - 1)
    if (error) {
      console.error('Expenses load failed', error.code)
      return <ExpensesClient expenses={[]} loadFailed {...await staffResult} />
    }
    expenses.push(...data)
    if (data.length < batchSize) break
  }

  return <ExpensesClient expenses={expenses} loadFailed={false} {...await staffResult} />
}
