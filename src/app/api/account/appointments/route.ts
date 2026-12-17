import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const sessionClient = await createClient()
  const { data: { user } } = await sessionClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
  const { data: profile, error: profileError } = await admin.from('user_profiles')
    .select('role').eq('id', user.id).maybeSingle()
  if (profileError) {
    console.error('Customer profile lookup failed', profileError.code)
    return NextResponse.json({ error: 'Could not load customer profile' }, { status: 500 })
  }
  if (profile?.role !== 'customer') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { data: customer, error: customerError } = await admin.from('customers')
    .select('id').eq('user_id', user.id).maybeSingle()
  if (customerError) {
    console.error('Customer record lookup failed', customerError.code)
    return NextResponse.json({ error: 'Could not load customer bookings' }, { status: 500 })
  }
  if (!customer) return NextResponse.json({ appointments: [] })

  const { data: appointments, error } = await admin.from('appointments')
    .select(`
      id, booking_number, scheduled_date, scheduled_start, status, final_price, tenant_id,
      appointment_services(service_name_ar),
      customer_addresses(district_ar, city_ar)
    `)
    .eq('customer_id', customer.id)
    .order('scheduled_date', { ascending: false })
    .limit(20)
  if (error) {
    console.error('Customer bookings load failed', error.code)
    return NextResponse.json({ error: 'Could not load customer bookings' }, { status: 500 })
  }

  return NextResponse.json({ appointments })
}
