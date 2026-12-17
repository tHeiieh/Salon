import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { isMissingSalovixProfilesTable } from '@/lib/salovix-auth'

export async function getAuthContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  const { data: salovixProfile, error: salovixError } = await admin
    .from('salovix_profiles')
    .select('tenant_id, role')
    .eq('user_id', user.id)
    .maybeSingle()
  if (salovixError && !isMissingSalovixProfilesTable(salovixError)) {
    console.error('SALOVIX dashboard role lookup failed', salovixError.code)
    redirect('/salovix/manager/login')
  }
  if (salovixProfile?.role === 'manager') {
    return {
      user,
      tenantId: salovixProfile.tenant_id as string,
      role: 'salovix_manager',
      admin,
    }
  }

  const { data: profile } = await admin
    .from('user_profiles')
    .select('tenant_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.tenant_id) redirect('/auth/login')

  return { user, tenantId: profile.tenant_id as string, role: profile.role as string, admin }
}

export async function getSalonDashboardContext() {
  const context = await getAuthContext()
  if (!['salon_owner', 'salon_staff', 'salovix_manager'].includes(context.role)) redirect('/auth/login')
  return context
}
