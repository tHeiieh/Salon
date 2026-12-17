import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { isMissingSalovixProfilesTable } from '@/lib/salovix-auth'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  const { data: salovixProfile, error: salovixProfileError } = await admin
    .from('salovix_profiles')
    .select('user_id, tenant_id, role, name, tenants(*)')
    .eq('user_id', user.id)
    .maybeSingle()
  if (salovixProfileError && !isMissingSalovixProfilesTable(salovixProfileError)) {
    console.error('Dashboard SALOVIX profile lookup failed', salovixProfileError.code)
    redirect('/salovix/manager/login')
  }

  let profile
  if (salovixProfile?.role === 'manager') {
    profile = {
      ...salovixProfile,
      id: salovixProfile.user_id,
      role: 'salovix_manager',
      name_ar: salovixProfile.name,
      name_en: salovixProfile.name,
    }
  } else {
    if (salovixProfile?.role === 'customer') redirect('/salovix')
    const { data: salonProfile } = await admin
      .from('user_profiles')
      .select('*, tenants(*)')
      .eq('id', user.id)
      .maybeSingle()
    profile = salonProfile
  }

  if (!profile) redirect('/auth/login')
  if (profile.role === 'superadmin') redirect('/admin')
  if (profile.role === 'employee') redirect('/portal')
  if (!['salon_owner', 'salon_staff', 'salovix_manager'].includes(profile.role)) redirect('/salovix')

  // Fetch tenant profile separately to avoid one-to-one join coercion issues
  const { data: tenantProfiles } = await admin
    .from('tenant_profiles')
    .select('name_ar, logo_url')
    .eq('tenant_id', profile.tenant_id)
    .limit(1)

  const profileWithTenantProfile = {
    ...profile,
    tenants: profile.tenants
      ? { ...profile.tenants, tenant_profiles: tenantProfiles || [] }
      : null,
  }

  return (
    <div
      dir="rtl"
      className="salon-admin"
      style={{
        display: 'flex',
        height: '100vh',
        overflow: 'hidden',
        backgroundColor: '#f9f9f9',
      }}
    >
      <DashboardShell userProfile={profileWithTenantProfile}>
        {children}
      </DashboardShell>
    </div>
  )
}
