import { z } from 'zod'
import type { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { APPOINTMENT_STATUS_AR, formatCurrency } from '@/lib/utils'
import { getPaymentSource, isTestPayment, paymentMethods, paymentSources, paymentStatuses } from '@/lib/payment-sources'
import { EXPENSE_TYPES, PAYMENT_STATUSES, RECIPIENT_TYPES, readExpenseDetails, type Expense } from '../expenses/expense'
import type { StockItem } from '../stock/stock'
import type { ReportKind, SearchParams } from './catalog'
import { createReportDemo, type ReportDemo } from './demo-data'

type Context = Awaited<ReturnType<typeof getSalonDashboardContext>>
type ReportContext = Context & { demo?: ReportDemo }
type Option = { value: string; label: string }
export type Filter = { name: string; label: string; options?: Option[]; type?: 'date' | 'search' }
type Badge = { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }
type Cell = string | Badge | { text: string; href: string }
type Row = { id: string; cells: Cell[] }
export type ReportData = {
  columns: string[]
  rows: Row[]
  filters: Filter[]
  stats: { label: string; value: string }[]
  note?: string
  topServices?: { name: string; count: number }[]
}

const pageBatchSize = 500
const dayParser = z.iso.date()
const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' })
const displayDay = new Intl.DateTimeFormat('ar-SA', { calendar: 'gregory', timeZone: 'Asia/Riyadh', dateStyle: 'medium' })
const numberFormatter = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 3 })
const number = (value: number) => numberFormatter.format(value)
const amount = (value: number | null | undefined) => Number(value) || 0
const text = (value: string | null | undefined) => value || '—'
const date = (value: string | null | undefined) => value ? displayDay.format(new Date(value)) : '—'
const options = (labels: Record<string, string>): Option[] => Object.entries(labels).map(([value, label]) => ({ value, label }))
const matching = (filter: string, value: string | null) => !filter || value === filter
const count = (label: string, value: number) => ({ label, value: number(value) })
const badge = (text: string, tone: Badge['tone'] = 'neutral'): Badge => ({ text, tone })

export function param(params: SearchParams, key: string) {
  const value = params[key]
  return typeof value === 'string' ? value.trim().slice(0, 160) : ''
}

const nowInSalon = () => localDay.format(new Date())
const midnight = (day: string) => `${day}T00:00:00+03:00`

function withinPeriod(value: string | null, from: string, to: string) {
  return value !== null && value.slice(0, 10) >= from && value.slice(0, 10) <= to
}

function plusDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function getDateFilters(kind: ReportKind, params: SearchParams) {
  if (kind === 'stock' || kind === 'customers') return { values: {}, filters: [], invalid: false }
  const today = nowInSalon()
  const from = param(params, 'from') || `${today.slice(0, 7)}-01`
  const monthEnd = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10)
  const to = param(params, 'to') || (kind === 'bookings' ? monthEnd : today)
  const label = { bookings: 'الموعد', expenses: 'التسجيل', payments: 'العملية', revenue: 'التحصيل' }[kind]
  const filters: Filter[] = [{ name: 'from', label: `تاريخ ${label} من`, type: 'date' }, { name: 'to', label: 'إلى', type: 'date' }]
  return { values: { from, to }, filters, invalid: !dayParser.safeParse(from).success || !dayParser.safeParse(to).success || to < from }
}

async function readRows<T>(query: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = []
  for (let start = 0; ; start += pageBatchSize) {
    const { data, error } = await query(start, start + pageBatchSize - 1)
    if (error || !data) throw new Error(error?.message ?? 'Missing report data')
    rows.push(...data)
    if (data.length < pageBatchSize) return rows
  }
}

function related<T>(value: T | T[] | null): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined
}

type MoneyRow = { amount: number; currency: string | null }
function totals(rows: MoneyRow[]) {
  const byCurrency = new Map<string, number>()
  for (const row of rows) {
    const currency = /^[A-Z]{3}$/.test(row.currency ?? '') ? row.currency! : 'SAR'
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + Math.round(amount(row.amount) * 100))
  }
  return [...byCurrency].sort().map(([currency, cents]) => formatCurrency(cents / 100, currency)).join(' · ') || formatCurrency(0)
}

async function stockReport({ admin, tenantId, demo }: ReportContext, params: SearchParams): Promise<ReportData> {
  const items: StockItem[] = demo?.stock ?? await readRows((start, end) => admin.from('stock_items')
    .select('id,name,category,quantity,unit,value,alert_threshold,is_active')
    .eq('tenant_id', tenantId).order('name').order('id').range(start, end))
  const category = param(params, 'category')
  const statusLabels = { available: 'متوفر', low: 'منخفض', empty: 'نفد', inactive: 'غير نشط' }
  const status = (item: StockItem) => {
    if (!item.is_active) return 'inactive'
    if (amount(item.quantity) <= 0) return 'empty'
    return item.alert_threshold !== null && amount(item.quantity) <= amount(item.alert_threshold) ? 'low' : 'available'
  }
  const q = param(params, 'q').toLowerCase()
  const selected = items.filter(item => matching(category, item.category) && matching(param(params, 'status'), status(item)) && item.name.toLowerCase().includes(q))
  const tones = { available: 'good', low: 'warn', empty: 'bad', inactive: 'neutral' } as const
  return {
    filters: [
      { name: 'q', label: 'اسم المنتج', type: 'search' },
      { name: 'category', label: 'الفئة', options: [...new Set(items.flatMap(item => item.category ? [item.category] : []))].sort().map(value => ({ value, label: value })) },
      { name: 'status', label: 'الحالة', options: options(statusLabels) },
    ],
    columns: ['المنتج', 'الفئة', 'الكمية', 'الوحدة', 'سعر المنتج', 'قيمة المخزون', 'الحالة'],
    stats: [
      count('الأصناف', selected.length), count('منخفضة أو نافدة', selected.filter(item => ['low', 'empty'].includes(status(item))).length),
      { label: 'قيمة المخزون حسب سعر المنتج', value: formatCurrency(selected.reduce((sum, item) => sum + amount(item.quantity) * amount(item.value), 0)) },
    ],
    rows: selected.map(item => ({
      id: item.id,
      cells: [item.name, text(item.category), number(amount(item.quantity)), text(item.unit), formatCurrency(amount(item.value)),
        formatCurrency(amount(item.quantity) * amount(item.value)), badge(statusLabels[status(item)], tones[status(item)])],
    })),
  }
}

async function expensesReport({ admin, tenantId, demo }: ReportContext, params: SearchParams, from: string, to: string): Promise<ReportData> {
  const expenses: Expense[] = demo?.expenses.filter(expense => withinPeriod(expense.created_at, from, to)) ?? await readRows((start, end) => admin.from('expenses')
    .select('id,reference_number,expense_type,total_amount,due_date,payment_status,notes,created_at')
    .eq('tenant_id', tenantId).gte('created_at', midnight(from)).lt('created_at', midnight(plusDays(to, 1)))
    .order('created_at', { ascending: false }).order('id').range(start, end))
  const selected = expenses.map(expense => ({
    expense,
    details: readExpenseDetails(expense.notes),
    status: expense.payment_status === 'paid' ? 'paid' as const : 'unpaid' as const,
  })).filter(({ expense, details, status }) => matching(param(params, 'type'), expense.expense_type)
    && matching(param(params, 'status'), status) && matching(param(params, 'recipient'), details.recipientType))
  const sum = (status?: keyof typeof PAYMENT_STATUSES) => formatCurrency(selected.reduce(
    (total, row) => total + (matching(status ?? '', row.status) ? Math.round(amount(row.expense.total_amount) * 100) : 0), 0,
  ) / 100)
  return {
    filters: [
      { name: 'type', label: 'النوع', options: [...new Set([...EXPENSE_TYPES, ...expenses.flatMap(expense => expense.expense_type ? [expense.expense_type] : [])])].map(value => ({ value, label: value })) },
      { name: 'status', label: 'الحالة', options: options(PAYMENT_STATUSES) },
      { name: 'recipient', label: 'نوع الجهة', options: RECIPIENT_TYPES.map(value => ({ value, label: value })) },
    ],
    columns: ['المرجع', 'النوع', 'البند', 'الجهة', 'تاريخ التسجيل', 'الاستحقاق', 'المبلغ الكلي', 'الحالة'],
    stats: [{ label: 'إجمالي المصروفات', value: sum() }, { label: 'تم الدفع', value: sum('paid') }, { label: 'لم يتم الدفع', value: sum('unpaid') }],
    rows: selected.map(({ expense, details, status }) => ({
      id: expense.id,
      cells: [text(expense.reference_number), text(expense.expense_type), text(details.item), text([details.recipientType, details.recipientName].filter(Boolean).join(' · ')),
        date(expense.created_at), date(expense.due_date), formatCurrency(amount(expense.total_amount)), badge(PAYMENT_STATUSES[status], status === 'paid' ? 'good' : 'warn')],
    })),
  }
}

async function paymentsReport({ admin, tenantId, demo }: ReportContext, params: SearchParams, from: string, to: string, revenue: boolean): Promise<ReportData> {
  const payments = demo?.payments.filter(payment => withinPeriod(payment.created_at, from, to) && (!revenue || payment.status === 'paid'))
    ?? await readRows((start, end) => {
    let query = admin.from('payments')
      .select('id,amount,currency,payment_method,status,tap_charge_id,metadata,created_at,appointment:appointments(id,booking_number,customer:customers(name))')
      .eq('tenant_id', tenantId).gte('created_at', midnight(from)).lt('created_at', midnight(plusDays(to, 1)))
    if (revenue) query = query.eq('status', 'paid')
    return query.order('created_at', { ascending: false }).order('id').range(start, end)
  })
  const selected = payments.map(payment => ({
    ...payment,
    source: getPaymentSource(payment),
    test: isTestPayment(payment.metadata),
    sample: (payment.metadata as { report_sample?: boolean } | null)?.report_sample === true,
  }))
    .filter(payment => matching(param(params, 'method'), payment.payment_method) && matching(param(params, 'source'), payment.source)
      && (revenue ? payment.source !== 'other' && (!payment.test || payment.sample) : matching(param(params, 'status'), payment.status)))
  const collected = selected.filter(payment => !payment.sample)
  const samples = selected.filter(payment => payment.sample)
  const tone = (status: string) => status === 'paid' ? 'good' : status === 'pending' ? 'warn' : status === 'failed' ? 'bad' : 'neutral'
  const methods = { ...paymentMethods }
  for (const payment of payments) methods[payment.payment_method] ??= payment.payment_method
  return {
    filters: [
      { name: 'source', label: 'المصدر', options: options(revenue ? { cashier: paymentSources.cashier, online: paymentSources.online } : paymentSources) },
      { name: 'method', label: 'طريقة الدفع', options: options(methods) },
      ...(!revenue ? [{ name: 'status', label: 'الحالة', options: options(paymentStatuses) }] : []),
    ],
    columns: ['التاريخ', 'المرجع', 'العميل أو البيان', 'المصدر', 'طريقة الدفع', 'المبلغ', ...(revenue ? [] : ['الحالة'])],
    stats: revenue ? [
      { label: 'إجمالي الإيرادات المحصّلة', value: totals(collected) },
      { label: 'نقاط البيع', value: totals(collected.filter(payment => payment.source === 'cashier')) },
      { label: 'الدفع الإلكتروني', value: totals(collected.filter(payment => payment.source === 'online')) },
      ...(samples.length ? [
        { label: 'إجمالي الأمثلة التجريبية', value: totals(samples) },
        { label: 'نقاط البيع التجريبية', value: totals(samples.filter(payment => payment.source === 'cashier')) },
        { label: 'الدفع الإلكتروني التجريبي', value: totals(samples.filter(payment => payment.source === 'online')) },
      ] : []),
    ] : [
      count('العمليات المسجّلة', selected.length),
      count('تم الدفع', selected.filter(payment => payment.status === 'paid').length),
      count('قيد الانتظار', selected.filter(payment => payment.status === 'pending').length),
    ],
    rows: selected.map(payment => {
      const appointment = related(payment.appointment)
      const reference = appointment ? (demo ? appointment.booking_number : { text: appointment.booking_number, href: `/dashboard/appointments/${appointment.id}` })
        : payment.tap_charge_id || `${payment.source === 'cashier' ? 'POS-' : ''}${payment.id.slice(0, 8).toUpperCase()}`
      const statusLabel = paymentStatuses[payment.status as keyof typeof paymentStatuses] ?? payment.status
      const methodLabel = paymentMethods[payment.payment_method] ?? payment.payment_method
      const items = (payment.metadata as { items?: { name: string; quantity: number }[] } | null)?.items
      const details = payment.source === 'cashier' && Array.isArray(items)
        ? items.filter(item => typeof item?.name === 'string' && Number.isFinite(item.quantity))
          .map(item => `${item.name} × ${number(item.quantity)}`).join('، ')
        : related(appointment?.customer ?? null)?.name
      return {
        id: payment.id,
        cells: [date(payment.created_at), reference, text(details),
          payment.sample ? badge(`${paymentSources[payment.source]} · تجريبي`, 'warn') : paymentSources[payment.source],
          methodLabel, totals([payment]), ...(revenue ? [] : [badge(payment.test || payment.sample ? `${statusLabel} · تجريبية` : statusLabel, tone(payment.status))])],
      }
    }),
    note: revenue ? 'الإيرادات المحصّلة تشمل المدفوعات من المصدرين. تظهر أمثلة الصالون التجريبي في إجمالياتها الخاصة.' : undefined,
  }
}

async function bookingsReport({ admin, tenantId, demo }: ReportContext, params: SearchParams, from: string, to: string): Promise<ReportData> {
  const appointments = demo?.bookings.filter(appointment => withinPeriod(appointment.scheduled_date, from, to))
    ?? await readRows((start, end) => admin.from('appointments')
    .select('id,booking_number,scheduled_date,scheduled_start,status,final_price,employee_id,customer:customers(name),employee:employees(name_ar),services:appointment_services(service_name_ar)')
    .eq('tenant_id', tenantId).gte('scheduled_date', from).lte('scheduled_date', to)
    .order('scheduled_date', { ascending: false }).order('scheduled_start', { ascending: false }).order('id').range(start, end))
  const employees = new Map<string, string>()
  const services = new Map<string, number>()
  for (const appointment of appointments) {
    if (appointment.employee_id) employees.set(appointment.employee_id, related(appointment.employee)?.name_ar ?? 'أخصائية')
  }
  const selected = appointments.filter(appointment => matching(param(params, 'status'), appointment.status)
    && matching(param(params, 'employee'), appointment.employee_id ?? 'unassigned'))
  for (const appointment of selected) {
    if (['cancelled', 'rejected', 'no_show', 'payment_pending'].includes(appointment.status)) continue
    for (const service of appointment.services ?? []) {
      services.set(service.service_name_ar, (services.get(service.service_name_ar) ?? 0) + 1)
    }
  }
  return {
    filters: [
      { name: 'status', label: 'الحالة', options: options(APPOINTMENT_STATUS_AR) },
      { name: 'employee', label: 'الأخصائية', options: [...options(Object.fromEntries(employees)), { value: 'unassigned', label: 'بدون تعيين' }] },
    ],
    columns: ['الحجز', 'الموعد', 'العميل', 'الأخصائية', 'الخدمات', 'قيمة الحجز', 'الحالة'],
    stats: [count('الحجوزات', selected.length), count('المكتملة', selected.filter(row => row.status === 'completed').length),
      count('الملغاة', selected.filter(row => row.status === 'cancelled').length)],
    rows: selected.map(row => ({
      id: row.id,
      cells: [demo ? row.booking_number : { text: row.booking_number, href: `/dashboard/appointments/${row.id}` }, `${date(row.scheduled_date)} · ${row.scheduled_start.slice(0, 5)}`,
        text(related(row.customer)?.name), text(related(row.employee)?.name_ar), text(row.services?.map(service => service.service_name_ar).join('، ')),
        formatCurrency(amount(row.final_price)), badge(APPOINTMENT_STATUS_AR[row.status] ?? row.status, row.status === 'completed' ? 'good' : row.status === 'cancelled' ? 'bad' : 'neutral')],
    })),
    topServices: [...services].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5),
  }
}

async function customersReport({ admin, tenantId, demo }: ReportContext, params: SearchParams): Promise<ReportData> {
  const today = nowInSalon()
  const newFrom = plusDays(today, -29)
  const newSince = Date.parse(midnight(newFrom))
  const activeFrom = plusDays(today, -89)
  const [customers, visits] = demo ? [
    demo.customers,
    demo.bookings.filter(booking => booking.status === 'completed' && withinPeriod(booking.scheduled_date, activeFrom, today)),
  ] : await Promise.all([
    readRows((start, end) => admin.from('customers').select('id,name,phone,created_at')
      .eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(start, end)),
    readRows((start, end) => admin.from('appointments').select('id,customer_id,scheduled_date')
      .eq('tenant_id', tenantId).eq('status', 'completed').gte('scheduled_date', activeFrom).lte('scheduled_date', today)
      .order('scheduled_date', { ascending: false }).order('id').range(start, end)),
  ])
  const latest = new Map<string, string>()
  for (const visit of visits) {
    if (!latest.has(visit.customer_id)) latest.set(visit.customer_id, visit.scheduled_date)
  }
  const labels = { new: 'جديد', current: 'حالي', inactive: 'غير نشط' }
  const q = param(params, 'q').toLowerCase()
  const searched = customers.filter(customer => customer.name.toLowerCase().includes(q) || customer.phone.includes(q)).map(customer => ({
    ...customer,
    lastVisit: latest.get(customer.id),
    segment: (customer.created_at && Date.parse(customer.created_at) >= newSince ? 'new'
      : latest.has(customer.id) ? 'current' : 'inactive') as keyof typeof labels,
  }))
  const selected = searched.filter(customer => matching(param(params, 'segment'), customer.segment))
  return {
    filters: [{ name: 'q', label: 'الاسم أو رقم الجوال', type: 'search' }, { name: 'segment', label: 'فئة العميل', options: options(labels) }],
    columns: ['العميل', 'الجوال', 'تاريخ التسجيل', 'آخر حجز مكتمل خلال ٩٠ يومًا', 'الفئة'],
    stats: [count('الجدد', searched.filter(row => row.segment === 'new').length),
      count('الحاليون', searched.filter(row => row.segment === 'current').length), count('غير النشطين', searched.filter(row => row.segment === 'inactive').length)],
    rows: selected.map(customer => ({
      id: customer.id,
      cells: [customer.name, customer.phone, date(customer.created_at), date(customer.lastVisit),
        badge(labels[customer.segment], customer.segment === 'current' ? 'good' : customer.segment === 'inactive' ? 'warn' : 'neutral')],
    })),
    note: 'جديد عند التسجيل خلال آخر ٣٠ يومًا. للعميل الأقدم، وجود حجز مكتمل خلال آخر ٩٠ يومًا يجعله حاليًا، وإلا يظهر ضمن غير النشطين.',
  }
}

export async function loadReport(kind: ReportKind, context: Context, params: SearchParams, from: string, to: string, demo = false) {
  const reportContext = demo ? { ...context, demo: createReportDemo(nowInSalon(), plusDays) } : context
  switch (kind) {
    case 'stock': return stockReport(reportContext, params)
    case 'expenses': return expensesReport(reportContext, params, from, to)
    case 'payments': return paymentsReport(reportContext, params, from, to, false)
    case 'bookings': return bookingsReport(reportContext, params, from, to)
    case 'customers': return customersReport(reportContext, params)
    case 'revenue': return paymentsReport(reportContext, params, from, to, true)
  }
}
