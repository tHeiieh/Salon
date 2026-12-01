import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { ExpensesClient } from './ExpensesClient'
import type { Expense } from './expense'

export default async function ExpensesPage() {
  const { tenantId, admin } = await getSalonDashboardContext()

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
      return <ExpensesClient expenses={[]} loadFailed />
    }
    expenses.push(...data)
    if (data.length < batchSize) break
  }

  return <ExpensesClient expenses={expenses} loadFailed={false} />
}
