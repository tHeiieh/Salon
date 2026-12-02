import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// This script is only invoked by the one deployment that writes the examples.
if (process.env.VERCEL_ENV === 'preview') process.exit(0)
if (process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'production') {
  throw new Error('Report examples require the requested Vercel production deployment.')
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const tenantId = '11111111-1111-1111-1111-111111111111'
if (!key || !url || new URL(url).origin !== 'https://satluqqzluoohhvbhfjm.supabase.co') {
  throw new Error('Unexpected database configuration for the report examples.')
}
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const tenant = await admin.from('tenants').select('id').eq('id', tenantId).eq('slug', 'luxe').eq('status', 'active').maybeSingle()
if (tenant.error || !tenant.data) throw new Error('The demo salon could not be verified.')

const id = (table, n) => {
  const hex = createHash('sha256').update(`${tenantId}:report-example:v1:${table}:${n}`).digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}
const row = (table, n, values) => ({ id: id(table, n), tenant_id: tenantId, ...values })
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const day = (offset) => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}
const at = (offset, time = '08:00:00') => `${day(offset)}T${time}+03:00`
const label = (name) => `${name} (تجريبي)`
const { data: services, error: serviceError } = await admin.from('services')
  .select('id,name_ar,name_en,price,duration_minutes').eq('tenant_id', tenantId).eq('is_active', true).order('id').limit(3)
if (serviceError || !services?.length) throw new Error('No catalog services found for the report examples.')
const serviceAt = (index) => services[index % services.length]

const stock = [
  ['شامبو ترطيب', 'العناية بالشعر', 18, 'عبوة', 32, 5],
  ['ماسك الشعر', 'العناية بالشعر', 3, 'عبوة', 45, 5],
  ['طلاء وردي', 'الأظافر', 0, 'عبوة', 16, 3],
  ['فرشاة مكياج', 'المكياج', 11, 'قطعة', 12, 4],
].map(([name, category, quantity, unit, value, alert_threshold], n) => row('stock', n, {
  name: label(name), category, quantity, unit, value, alert_threshold, is_active: true,
}))
const expenses = [
  ['مشتريات', 'مستلزمات الشعر', 'مورد', 'مورد أمثلة ١', 320, 'paid', 0],
  ['سلفة', 'سلفة موظفة', 'موظف', 'ريما التجريبية', 200, 'unpaid', 4],
  ['صيانة', 'صيانة أدوات الصالون', 'مورد', 'مورد أمثلة ٢', 155, 'paid', 1],
  ['تسويق', 'تصوير الخدمات', 'مورد', 'مورد أمثلة ٣', 250, 'unpaid', 7],
].map(([expense_type, name, recipientType, recipientName, total_amount, payment_status, due], n) => row('expense', n, {
  reference_number: `DEMO-RPT-E${n + 1}`, expense_type, total_amount, amount_before_tax: total_amount, tax_amount: 0,
  payment_status, payment_method: 'cash', status: 'submitted', due_date: day(due), created_at: at(0),
  notes: 'salon-expense-details:v1:' + JSON.stringify({ item: label(name), recipientType, recipientName }),
}))
const customers = [0, -6, -45, -65, -130, -160].map((age, n) => row('customer', n, {
  name: `عميلة تجريبية ${n + 1}`, phone: `00000009${String(n + 1).padStart(2, '0')}`, created_at: at(age),
}))
const addresses = customers.slice(0, 4).map((customer, n) => row('address', n, {
  customer_id: customer.id, label: 'تجريبي', city_ar: 'الرياض', city_en: 'Riyadh',
  district_ar: 'حي تجريبي', district_en: 'Sample district',
}))
const bookings = ['cancelled', 'no_show', 'completed', 'completed'].map((status, n) => {
  const service = serviceAt(n)
  const start = 8 + n * 2
  const time = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`
  const end = time(Math.min(start * 60 + service.duration_minutes, 23 * 60 + 59))
  return row('booking', n, {
    booking_number: `DEMO-RPT-B${n + 1}`, customer_id: customers[n].id, address_id: addresses[n].id, status,
    scheduled_date: day(0), scheduled_start: time(start * 60), scheduled_end: end,
    total_price: service.price, final_price: service.price, payment_method: 'online', payment_status: status === 'completed' ? 'paid' : 'pending',
    completed_at: status === 'completed' ? at(0) : null, created_at: at(0), notes: 'حجز تجريبي لاختبار التقارير',
  })
})
const bookingServices = bookings.map((booking, n) => {
  const service = serviceAt(n)
  return row('booking-service', n, {
    appointment_id: booking.id, service_id: service.id, service_name_ar: service.name_ar,
    service_name_en: service.name_en, duration_minutes: service.duration_minutes, price: service.price,
  })
})
const payments = [
  ['cash', 'paid', 90, null], ['card', 'paid', 175, null],
  ['online', 'paid', bookings[2].final_price, bookings[2]], ['online', 'paid', bookings[3].final_price, bookings[3]],
  ['online', 'pending', bookings[0].final_price, bookings[0]], ['online', 'refunded', 85, null],
].map(([payment_method, status, amount, booking], n) => row('payment', n, {
  appointment_id: booking?.id ?? null, amount, currency: 'SAR', payment_method, status, created_at: at(0, `0${n + 1}:00:00`),
  idempotency_key: `report-example:${tenantId}:${n}`,
  metadata: {
    report_sample: true, live_mode: false,
    source: payment_method === 'online' ? 'online' : 'cashier',
    ...(payment_method !== 'online' && { items: [{ name: label(serviceAt(n).name_ar), quantity: 1 }] }),
  },
}))

const writes = [
  ['stock_items', stock], ['expenses', expenses], ['customers', customers], ['customer_addresses', addresses],
  ['appointments', bookings], ['appointment_services', bookingServices], ['payments', payments],
]
for (const [table, rows] of writes) {
  const preflight = await admin.from(table).select(Object.keys(rows[0]).join(',')).eq('tenant_id', tenantId).limit(0)
  if (preflight.error) throw new Error(`Cannot write report examples to ${table}: ${preflight.error.code}`)
}
for (const [table, rows] of writes) {
  const { error } = await admin.from(table).upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
  if (error) throw new Error(`Cannot save report examples in ${table}: ${error.code}`)
  const { data, error: readError } = await admin.from(table).select('id').eq('tenant_id', tenantId).in('id', rows.map(row => row.id))
  if (readError || data?.length !== rows.length) throw new Error(`Could not verify report examples in ${table}.`)
  console.log(`Verified ${data.length} report examples in ${table}.`)
}
