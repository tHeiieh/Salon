import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { BOOKABLE_STAFF_FILTER } from '@/lib/staff-jobs'
import { CashierClient } from './CashierClient'

export default async function CashierPage() {
  const { tenantId, admin } = await getSalonDashboardContext()

  const [{ data: services, error: servicesError }, { data: employees }] = await Promise.all([
    admin.from('services')
      .select('id, name_ar, name_en, price, duration_minutes, category:service_categories(name_ar)')
      .eq('tenant_id', tenantId)
      .eq('is_active', true)
      .order('name_ar'),
    admin.from('employees')
      .select('id, name_ar')
      .eq('tenant_id', tenantId)
      .eq('is_active', true)
      .or(BOOKABLE_STAFF_FILTER),
  ])

  const catalog = (services ?? []).map(({ category, ...service }) => ({
    ...service,
    category_ar: (Array.isArray(category) ? category[0] : category)?.name_ar,
  }))
  return <CashierClient services={catalog} employees={employees ?? []} loadFailed={Boolean(servicesError)} />
}
