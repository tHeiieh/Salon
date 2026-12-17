'use client'

import { useRouter } from 'next/navigation'
import { BookingFlow } from '@/components/booking/BookingFlow'
import type { Employee, ServiceCategory, TenantProfile } from '@/types'

export function SalovixBooking({ tenant, categories, employees }: {
  tenant: TenantProfile
  categories: ServiceCategory[]
  employees: Employee[]
}) {
  const router = useRouter()
  return (
    <BookingFlow
      tenant={tenant}
      displayWord="SALOVIX"
      brandName="SALOVIX"
      initialServices={[]}
      allCategories={categories}
      employees={employees}
      onClose={() => router.push('/salovix')}
    />
  )
}
