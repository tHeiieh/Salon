import { combineStaffDirectory, loadDirectoryRows, loadStaffProfiles, type EmployeeRecord, type StaffAdmin } from '@/lib/server/staff-directory'
import type { ExpenseStaffMember } from './expense'

export async function loadExpenseStaff(admin: StaffAdmin, tenantId: string): Promise<ExpenseStaffMember[]> {
  const [employees, profiles] = await Promise.all([
    loadDirectoryRows<EmployeeRecord>((start, end) => admin.from('employees')
      .select('id,user_id,name_ar,name_en,is_active,specializations').eq('tenant_id', tenantId).order('id').range(start, end)),
    loadStaffProfiles(admin, tenantId),
  ])
  return combineStaffDirectory(employees, profiles).map(({ id, name, job, active }) => ({ id, name, job, active }))
}
