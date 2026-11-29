import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { ExpensesClient } from './ExpensesClient'

export default async function ExpensesPage() {
  const { tenantId, admin } = await getSalonDashboardContext()

  const { data: expenses, error } = await admin
    .from('expenses')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) console.error('Expenses load failed', error.code)
  return <ExpensesClient expenses={expenses ?? []} loadFailed={Boolean(error)} />
}
