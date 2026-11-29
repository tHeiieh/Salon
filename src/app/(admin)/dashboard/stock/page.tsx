import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { StockClient } from './StockClient'

export default async function StockPage() {
  const { tenantId, admin } = await getSalonDashboardContext()

  const { data: items, error } = await admin
    .from('stock_items')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) console.error('Stock load failed', error.code)
  return <StockClient items={items ?? []} loadFailed={Boolean(error)} />
}
