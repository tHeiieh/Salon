import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { combineStaffDirectory, loadDirectoryRows, loadStaffProfiles, type EmployeeRecord } from '@/lib/server/staff-directory'
import { EmployeesClient, type TeamEmployee } from './EmployeesClient'

export default async function EmployeesPage() {
  const { tenantId, admin, role } = await getSalonDashboardContext()
  const directory = await Promise.all([
    loadDirectoryRows<EmployeeRecord & TeamEmployee>((start, end) => admin.from('employees')
      .select('id,user_id,name_ar,name_en,phone,is_active,specializations,schedules:employee_schedules(day_of_week,is_working,start_time,end_time)')
      .eq('tenant_id', tenantId).order('id').range(start, end)),
    loadStaffProfiles(admin, tenantId),
  ]).catch((error: unknown) => {
    console.error('Employee directory load failed', error)
    return null
  })
  const members = directory ? combineStaffDirectory(...directory) : []
  return <EmployeesClient members={members} canEditShifts={role === 'salon_owner'} loadFailed={!directory} />
}
