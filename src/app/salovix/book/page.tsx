import { notFound } from 'next/navigation'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { getTenantBySlug } from '@/lib/tenant'
import { BOOKABLE_STAFF_FILTER } from '@/lib/staff-jobs'
import type { Employee, ServiceCategory } from '@/types'
import { SalovixBooking } from './SalovixBooking'

export const dynamic = 'force-dynamic'

export default async function SalovixBookPage() {
  const tenant = await getTenantBySlug('luxe')
  if (!tenant) notFound()

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )

  const [categoriesResult, employeesResult] = await Promise.all([
    admin.from('service_categories').select('*, services(*)').eq('tenant_id', tenant.tenant_id)
      .eq('is_active', true).order('sort_order'),
    admin.from('employees')
      .select('id, name_ar, name_en, photo_url, bio_ar, bio_en, specializations, employee_services(service_id), schedules:employee_schedules(*)')
      .eq('tenant_id', tenant.tenant_id).eq('is_active', true).or(BOOKABLE_STAFF_FILTER),
  ])
  if (categoriesResult.error || employeesResult.error) throw new Error('تعذّر تحميل خدمات الحجز')

  return (
    <SalovixBooking
      tenant={tenant}
      categories={(categoriesResult.data ?? []) as ServiceCategory[]}
      employees={(employeesResult.data ?? []) as unknown as Employee[]}
    />
  )
}
