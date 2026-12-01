import type { getSalonDashboardContext } from './getAuthContext'
import { getStaffJob, type StaffJob } from '@/lib/staff-jobs'

export type StaffAdmin = Awaited<ReturnType<typeof getSalonDashboardContext>>['admin']
type Profile = { id: string; role: string; name_ar: string | null; name_en: string | null; is_active: boolean | null }

export type EmployeeRecord = Omit<Profile, 'role'> & {
  user_id: string | null
  specializations: string[] | null
}

export async function loadDirectoryRows<Row>(readPage: (start: number, end: number) =>
  PromiseLike<{ data: Row[] | null; error: { code?: string } | null }>) {
  const rows: Row[] = []
  const size = 500
  for (let start = 0; ; start += size) {
    const { data, error } = await readPage(start, start + size - 1)
    if (error || !data) throw new Error('Staff directory query failed (' + error?.code + ')')
    rows.push(...data)
    if (data.length < size) return rows
  }
}

export function loadStaffProfiles(admin: StaffAdmin, tenantId: string) {
  return loadDirectoryRows<Profile>((start, end) => admin.from('user_profiles')
    .select('id,role,name_ar,name_en,is_active').eq('tenant_id', tenantId)
    .in('role', ['salon_owner', 'salon_staff', 'employee']).order('id').range(start, end))
}

export function combineStaffDirectory<Row extends EmployeeRecord>(employees: Row[], profiles: Profile[]) {
  const linkedUsers = new Set<string>()
  const entries = employees.flatMap(employee => {
    const name = employee.name_ar?.trim() || employee.name_en?.trim()
    if (!name) return []
    if (employee.user_id) linkedUsers.add(employee.user_id)
    return [{ id: 'employee:' + employee.id, name, job: getStaffJob(employee.specializations), active: employee.is_active !== false, employee }]
  })
  const accountEntries = profiles.flatMap(profile => {
    const name = profile.name_ar?.trim() || profile.name_en?.trim()
    if (!name || linkedUsers.has(profile.id)) return []
    const job: StaffJob = profile.role === 'salon_owner' ? 'manager'
      : profile.role === 'salon_staff' ? 'admin' : 'specialist'
    return [{ id: 'profile:' + profile.id, name, job, active: profile.is_active !== false, employee: null }]
  })
  return [...entries, ...accountEntries].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
}
