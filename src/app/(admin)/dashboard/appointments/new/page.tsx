import { BOOKABLE_STAFF_FILTER } from '@/lib/staff-jobs'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { ManualBooking } from './ManualBooking'

export default async function NewAppointmentPage() {
  const { tenantId, admin } = await getSalonDashboardContext()
  const [profile, categories, employees] = await Promise.all([
    admin.from('tenant_profiles').select('*').eq('tenant_id', tenantId).single(),
    admin.from('service_categories').select('*, services(*)').eq('tenant_id', tenantId).eq('is_active', true).order('sort_order'),
    admin.from('employees').select('id, name_ar, photo_url').eq('tenant_id', tenantId).eq('is_active', true).or(BOOKABLE_STAFF_FILTER).order('name_ar'),
  ])
  if (profile.error || categories.error || employees.error) throw new Error('تعذر تحميل بيانات الحجز')
  return <ManualBooking tenant={profile.data} categories={categories.data} employees={employees.data} />
}
