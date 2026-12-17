'use server'

import { z } from 'zod'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { getStaffJob, setStaffJob, STAFF_JOB_KEYS } from '@/lib/staff-jobs'
import { revalidatePath } from 'next/cache'

const employeeSchema = z.object({
  name_ar: z.string().trim().min(1).max(160),
  name_en: z.string().trim().max(160),
  phone: z.string().trim().max(30),
  is_active: z.boolean(),
  job: z.enum(STAFF_JOB_KEYS),
})

const shiftSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  end_time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  is_working: z.boolean(),
})

const shiftsSchema = z.array(shiftSchema).length(7).refine(
  shifts => new Set(shifts.map(shift => shift.day_of_week)).size === 7,
)

function refreshStaff() {
  revalidatePath('/dashboard/employees')
  revalidatePath('/dashboard/expenses')
  revalidatePath('/dashboard/appointments')
  revalidatePath('/dashboard/cashier')
}

export async function saveShifts(employeeId: string, input: unknown) {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = shiftsSchema.safeParse(input)
  if (!z.guid().safeParse(employeeId).success || !parsed.success) {
    return { error: 'راجع أيام وساعات العمل المدخلة.' }
  }

  const { data: employee, error: employeeError } = await admin.from('employees')
    .select('id').eq('id', employeeId).eq('tenant_id', tenantId).maybeSingle()
  if (employeeError) {
    console.error('Shift employee lookup failed', employeeError.code)
    return { error: 'تعذّر التحقق من الموظف. حاول مرة أخرى.' }
  }
  if (!employee) return { error: 'الموظف غير موجود في هذا الصالون.' }

  const { error } = await admin.from('employee_schedules').upsert(
    parsed.data.map(shift => ({ ...shift, employee_id: employeeId, tenant_id: tenantId })),
    { onConflict: 'employee_id,day_of_week' },
  )
  if (error) {
    console.error('Employee shifts save failed', error.code)
    return { error: 'تعذّر حفظ ساعات العمل. حاول مرة أخرى.' }
  }
  refreshStaff()
  return { ok: true as const }
}

export async function saveEmployee(id: string, input: unknown, creating: boolean) {
  const { tenantId, admin } = await getSalonDashboardContext()
  const parsed = employeeSchema.safeParse(input)
  if (!z.guid().safeParse(id).success || !parsed.success || typeof creating !== 'boolean') {
    return { error: 'راجع الاسم والدور ورقم الجوال.' }
  }

  const { data: existing, error: readError } = await admin.from('employees')
    .select('id,is_active,specializations').eq('id', id).eq('tenant_id', tenantId).maybeSingle()
  if (readError) return { error: 'تعذّر تحميل بيانات الموظف.' }
  if (!creating && !existing) return { error: 'الموظف غير موجود في هذا الصالون.' }
  if (creating && existing) {
    refreshStaff()
    return { ok: true as const }
  }

  const { job, ...form } = parsed.data
  const record = {
    ...form, name_en: form.name_en || form.name_ar, phone: form.phone || null,
    specializations: setStaffJob(existing?.specializations, job), updated_at: new Date().toISOString(),
  }

  if (existing && (job !== 'specialist' || !form.is_active) && existing.is_active !== false && getStaffJob(existing.specializations) === 'specialist') {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const { data: assigned, error } = await admin.from('appointments').select('id')
      .eq('tenant_id', tenantId).eq('employee_id', id).gte('scheduled_date', today)
      .not('status', 'in', '(completed,cancelled,rejected,no_show)').limit(1)
    if (error) return { error: 'تعذّر التحقق من الحجوزات المرتبطة بالموظف.' }
    if (assigned?.length) return { error: 'توجد حجوزات قائمة لهذه الأخصائية. انقلها إلى أخصائية أخرى قبل تغيير الدور أو إيقافها.' }
  }

  const result = existing
    ? await admin.from('employees').update(record).eq('id', id).eq('tenant_id', tenantId).select('id').maybeSingle()
    : await admin.from('employees').insert({ ...record, id, tenant_id: tenantId }).select('id').single()
  if (result.error || !result.data) {
    console.error('Employee save failed', result.error?.code)
    return { error: 'تعذّر حفظ الموظف. حاول مرة أخرى.' }
  }
  refreshStaff()
  return { ok: true as const }
}

export async function deleteEmployee(id: string) {
  const { tenantId, admin } = await getSalonDashboardContext()
  if (!z.guid().safeParse(id).success) return { error: 'اختر موظفًا صحيحًا.' }
  const { data, error } = await admin.from('employees').delete().eq('id', id).eq('tenant_id', tenantId)
    .select('id').maybeSingle()
  if (error || !data) return { error: 'تعذّر حذف الموظف. لو فيه حجوزات مرتبطة به، تقدر توقفه بعد إنهائها.' }
  refreshStaff()
  return { ok: true as const }
}
