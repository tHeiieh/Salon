import type { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import type { ExpenseStaffMember } from './expense'

type Admin = Awaited<ReturnType<typeof getSalonDashboardContext>>['admin']
type Profile = { id: string; role: string; name_ar: string | null; name_en: string | null; is_active: boolean | null }
type Specialist = Omit<Profile, 'role'> & { user_id: string | null }

async function loadDirectoryRows<Row>(readPage: (start: number, end: number) =>
  PromiseLike<{ data: Row[] | null; error: { code?: string } | null }>) {
  const rows: Row[] = []
  const pageSize = 500
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await readPage(start, start + pageSize - 1)
    if (error || !data) throw new Error('Staff directory query failed (' + error?.code + ')')
    rows.push(...data)
    if (data.length < pageSize) return rows
  }
}

export async function loadExpenseStaff(admin: Admin, tenantId: string): Promise<ExpenseStaffMember[]> {
  const [specialists, profiles] = await Promise.all([
    loadDirectoryRows<Specialist>((start, end) => admin.from('employees')
      .select('id,user_id,name_ar,name_en,is_active').eq('tenant_id', tenantId).order('id').range(start, end)),
    loadDirectoryRows<Profile>((start, end) => admin.from('user_profiles')
      .select('id,role,name_ar,name_en,is_active').eq('tenant_id', tenantId)
      .in('role', ['salon_owner', 'salon_staff', 'employee']).order('id').range(start, end)),
  ])

  const directory = new Map<string, ExpenseStaffMember>()
  for (const specialist of specialists) {
    const name = specialist.name_ar?.trim() || specialist.name_en?.trim()
    if (!name) continue
    const id = 'employee:' + specialist.id
    directory.set(specialist.user_id ? 'profile:' + specialist.user_id : id, {
      id, name, group: 'الأخصائيات', active: specialist.is_active !== false,
    })
  }
  for (const profile of profiles) {
    const id = 'profile:' + profile.id
    const existing = directory.get(id)
    if (existing && profile.role === 'employee') continue

    const name = profile.name_ar?.trim() || profile.name_en?.trim() || existing?.name
    if (!name) continue
    const group = profile.role === 'salon_owner' ? 'المديرون'
      : profile.role === 'salon_staff' ? 'الكاشير وطاقم الإدارة'
      : 'الأخصائيات'
    directory.set(id, { id, name, group, active: profile.is_active !== false })
  }
  return [...directory.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
}
