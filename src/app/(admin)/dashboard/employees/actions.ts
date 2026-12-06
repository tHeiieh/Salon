'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getDashboardContext } from '@/lib/server/getAuthContext'

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const week = z.array(z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_working: z.boolean(),
  start_time: clock,
  end_time: clock,
}).refine(day => !day.is_working || day.start_time < day.end_time)).length(7)
  .refine(days => new Set(days.map(day => day.day_of_week)).size === 7)

export async function saveShifts(employeeId: string, shifts: unknown) {
  const { tenantId, role, admin } = await getDashboardContext()
  if (role !== 'salon_owner') return { error: 'تعديل الشيفتات متاح لمالك الصالون' }
  const parsed = week.safeParse(shifts)
  if (!parsed.success) return { error: 'راجعي أوقات العمل لكل يوم. يجب أن تكون النهاية بعد البداية.' }

  const { data: employee } = await admin.from('employees').select('id')
    .eq('id', employeeId).eq('tenant_id', tenantId).maybeSingle()
  if (!employee) return { error: 'تعذر العثور على الموظفة' }

  const rows = parsed.data.map(day => ({ ...day, employee_id: employee.id, tenant_id: tenantId }))
  const { error } = await admin.from('employee_schedules').upsert(rows, { onConflict: 'employee_id,day_of_week' })
  if (error) return { error: 'تعذر حفظ الشيفتات' }
  revalidatePath('/dashboard/employees')
  return { error: null }
}
