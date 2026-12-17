import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    const base = process.env.NEXT_PUBLIC_APP_URL || `https://${process.env.VERCEL_URL}`
    return NextResponse.redirect(new URL('/auth/login?error=no_user', base))
  }

  // Use plain admin client (not SSR) so service role key isn't overridden by session cookies
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
  const { data: profile } = await admin
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const base = process.env.NEXT_PUBLIC_APP_URL || `https://${process.env.VERCEL_URL}`

  if (!profile) {
    return NextResponse.redirect(new URL(`/auth/login?error=no_profile&uid=${user.id}`, base))
  }

  if (profile.role === 'superadmin') {
    return NextResponse.redirect(new URL('/admin', base))
  }
  if (profile.role === 'employee') {
    return NextResponse.redirect(new URL('/portal', base))
  }
  if (profile.role === 'customer') {
    return NextResponse.redirect(new URL('/account', base))
  }
  if (!['salon_owner', 'salon_staff'].includes(profile.role)) {
    return NextResponse.redirect(new URL('/salovix', base))
  }
  return NextResponse.redirect(new URL('/dashboard', base))
}
