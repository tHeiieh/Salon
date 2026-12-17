import { NextRequest, NextResponse } from 'next/server'
import { getAvailableSlots } from '@/lib/scheduling'
import { createClient } from '@supabase/supabase-js'

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const tenantId = searchParams.get('tenantId')
  const date = searchParams.get('date')
  const serviceIdsStr = searchParams.get('serviceIds')
  const employeeId = searchParams.get('employeeId') || undefined

  if (!tenantId || !date || !serviceIdsStr) {
    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 })
  }

  const serviceIds = serviceIdsStr.split(',').filter(Boolean)

  try {
    const supabase = getAdminClient()
    const { data: services, error: svcErr } = await supabase
      .from('services')
      .select('*')
      .in('id', serviceIds)
      .eq('tenant_id', tenantId)
      .eq('is_active', true)

    if (svcErr) {
      console.error('Availability service lookup failed', svcErr.code)
      return NextResponse.json({ error: 'تعذّر تحميل المواعيد المتاحة' }, { status: 500 })
    }
    if (!services?.length || services.length !== serviceIds.length) {
      return NextResponse.json({ slots: [], employees: [] })
    }

    const result = await getAvailableSlots({
      tenantId,
      date,
      services,
      employeeId,
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Availability error:', error)
    return NextResponse.json({ error: 'تعذّر تحميل المواعيد المتاحة' }, { status: 500 })
  }
}
