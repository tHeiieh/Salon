import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    const base = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    return NextResponse.redirect(new URL('/auth/login', base))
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

  const base = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
  const audience = request.nextUrl.searchParams.get('audience')
  const nextPath = request.nextUrl.searchParams.get('next')
  const safeNextPath = nextPath?.startsWith('/') &&
    !nextPath.startsWith('//') &&
    !nextPath.includes('\\') &&
    new URL(nextPath, base).origin === new URL(base).origin
    ? nextPath
    : null

  if (!profile) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/auth/login', base))
  }

  if (audience === 'customer' && profile.role !== 'customer') {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/salovix', base))
  }

  const managementRoles = ['salon_owner', 'salon_staff', 'superadmin', 'employee']
  if (audience === 'management' && !managementRoles.includes(profile.role)) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/auth/login', base))
  }

  if (audience === 'customer' && profile.role === 'customer') {
    return NextResponse.redirect(new URL(safeNextPath || '/account', base))
  }
  if (audience === 'management' && managementRoles.includes(profile.role)) {
    if (profile.role === 'superadmin') return NextResponse.redirect(new URL('/admin', base))
    if (profile.role === 'employee') return NextResponse.redirect(new URL('/portal', base))
    return NextResponse.redirect(new URL(safeNextPath || '/dashboard', base))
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
