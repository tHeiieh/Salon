import { notFound } from 'next/navigation'
import { getTenantBySlug } from '@/lib/tenant'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { SalonLandingPage } from '@/components/booking/SalonLandingPage'
import { BOOKABLE_STAFF_FILTER } from '@/lib/staff-jobs'
import type { ServiceCategory, Employee } from '@/types'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function BookPage({ params }: Props) {
  const { slug } = await params
  const tenant = await getTenantBySlug(slug)
  if (!tenant) notFound()

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // Fetch services with categories
  const { data: categories } = await admin
    .from('service_categories')
    .select(`*, services (*)`)
    .eq('tenant_id', tenant.tenant_id)
    .eq('is_active', true)
    .order('sort_order')

  // Fetch active employees
  const { data: employees } = await admin
    .from('employees')
    .select(`id, name_ar, name_en, photo_url, bio_ar, bio_en, specializations, employee_services (service_id), schedules:employee_schedules (*)`)
    .eq('tenant_id', tenant.tenant_id)
    .eq('is_active', true)
    .or(BOOKABLE_STAFF_FILTER)

  return (
    <SalonLandingPage
      tenant={tenant}
      displayWord={slug === 'luxe' ? tenant.name_ar : 'جمال'}
      categories={(categories as ServiceCategory[]) || []}
      employees={(employees as unknown as Employee[]) || []}
    />
  )
}
