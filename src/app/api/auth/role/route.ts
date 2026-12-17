import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { isMissingSalovixProfilesTable } from '@/lib/salovix-auth'

export async function GET() {
  const sessionClient = await createClient()
  const { data: { user } } = await sessionClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
  const { data: salovixProfile, error: salovixError } = await admin.from('salovix_profiles')
    .select('role').eq('user_id', user.id).maybeSingle()
  if (salovixError && !isMissingSalovixProfilesTable(salovixError)) {
    console.error('SALOVIX role lookup failed', salovixError.code)
    return NextResponse.json({ error: 'Could not verify SALOVIX account role' }, { status: 500 })
  }
  if (salovixProfile) {
    return NextResponse.json({
      role: salovixProfile.role === 'manager' ? 'salovix_manager' : 'salovix_customer',
    })
  }

  const { data: profile, error } = await admin.from('user_profiles')
    .select('role').eq('id', user.id).maybeSingle()
  if (error) {
    console.error('Authenticated role lookup failed', error.code)
    return NextResponse.json({ error: 'Could not verify account role' }, { status: 500 })
  }
  if (!profile) return NextResponse.json({ error: 'Account role not found' }, { status: 404 })

  return NextResponse.json({ role: profile.role })
}
