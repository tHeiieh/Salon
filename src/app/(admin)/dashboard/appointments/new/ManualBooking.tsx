'use client'

import { useRouter } from 'next/navigation'
import { BookingFlow } from '@/components/booking/BookingFlow'
import type { TenantProfile, ServiceCategory, Employee } from '@/types'

interface Props {
  tenant: TenantProfile
  categories: ServiceCategory[]
  employees: Pick<Employee, 'id' | 'name_ar' | 'photo_url'>[]
}

export function ManualBooking({ tenant, categories, employees }: Props) {
  const router = useRouter()
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">حجز جديد</h1>
      <BookingFlow tenant={tenant} displayWord={tenant.name_ar} initialServices={[]} allCategories={categories}
        employees={employees as Employee[]}
        onClose={() => router.push('/dashboard/appointments')}
        onBooked={id => {
          router.push(`/dashboard/appointments/${id}`)
          router.refresh()
        }}
      />
    </>
  )
}
