import { writeExpenseDetails, type Expense } from '../expenses/expense'
import type { StockItem } from '../stock/stock'

export function createReportDemo(today: string, dateOffset: (day: string, days: number) => string) {
  const day = (days: number) => dateOffset(today, days)
  const timestamp = (days: number, hour = '10') => `${day(days)}T${hour}:00:00+03:00`

  const stock: StockItem[] = [
    { id: 'stock-1', name: 'شامبو مرطّب', category: 'العناية بالشعر', quantity: 24, unit: 'عبوة', value: 28, alert_threshold: 5, is_active: true },
    { id: 'stock-2', name: 'بلسم للشعر', category: 'العناية بالشعر', quantity: 4, unit: 'عبوة', value: 22, alert_threshold: 5, is_active: true },
    { id: 'stock-3', name: 'طلاء أظافر وردي', category: 'الأظافر', quantity: 0, unit: 'عبوة', value: 18, alert_threshold: 3, is_active: true },
    { id: 'stock-4', name: 'إسفنجة مكياج', category: 'المكياج', quantity: 12, unit: 'قطعة', value: 6, alert_threshold: 4, is_active: true },
    { id: 'stock-5', name: 'مزيل مكياج', category: 'المكياج', quantity: 2, unit: 'عبوة', value: 42, alert_threshold: 2, is_active: true },
    { id: 'stock-6', name: 'مبرد أظافر', category: 'الأظافر', quantity: 5, unit: 'قطعة', value: 8, alert_threshold: 2, is_active: false },
  ]

  const expense = (id: number, expense_type: string, total_amount: number, payment_status: string, item: string,
    recipientType: 'مورد' | 'موظف', recipientName: string, dueIn: number, recorded = 0): Expense => ({
    id: `expense-${id}`, reference_number: `DEMO-EXP-${id}`, expense_type, total_amount, payment_status,
    notes: writeExpenseDetails({ item, recipientType, recipientName }), due_date: day(dueIn), created_at: timestamp(recorded),
  })
  const expenses = [
    expense(1, 'مشتريات', 420, 'paid', 'توريد مستلزمات الشعر', 'مورد', 'مورد تجريبي ١', 0),
    expense(2, 'سلفة', 250, 'unpaid', 'سلفة موظفة', 'موظف', 'ندى التجريبية', 4),
    expense(3, 'صيانة', 160, 'paid', 'صيانة مجفف الشعر', 'مورد', 'مورد تجريبي ٢', 0),
    expense(4, 'تسويق', 300, 'unpaid', 'تصوير محتوى الصالون', 'مورد', 'مورد تجريبي ٣', 7),
    expense(5, 'إيجار', 1800, 'paid', 'إيجار الشهر السابق', 'مورد', 'مورد تجريبي ٤', -32, -32),
  ]

  const customers = [
    { id: 'demo-customer-1', name: 'عميلة تجريبية ١', phone: '0500000001', created_at: timestamp(0) },
    { id: 'demo-customer-2', name: 'عميلة تجريبية ٢', phone: '0500000002', created_at: timestamp(-8) },
    { id: 'demo-customer-3', name: 'عميلة تجريبية ٣', phone: '0500000003', created_at: timestamp(-50) },
    { id: 'demo-customer-4', name: 'عميلة تجريبية ٤', phone: '0500000004', created_at: timestamp(-70) },
    { id: 'demo-customer-5', name: 'عميلة تجريبية ٥', phone: '0500000005', created_at: timestamp(-120) },
    { id: 'demo-customer-6', name: 'عميلة تجريبية ٦', phone: '0500000006', created_at: timestamp(-200) },
  ]

  const booking = (id: number, days: number, scheduled_start: string, status: string,
    customerIndex: number, employeeIndex: number, service: string, final_price: number) => ({
    id: `booking-${id}`, booking_number: `DEMO-B-${id}`, scheduled_date: day(days), scheduled_start, status, final_price,
    customer_id: customers[customerIndex].id, customer: [{ name: customers[customerIndex].name }],
    employee_id: `demo-employee-${employeeIndex}`, employee: [{ name_ar: employeeIndex === 1 ? 'ندى التجريبية' : 'ريم التجريبية' }],
    services: [{ service_name_ar: service }],
  })
  const bookings = [
    booking(4, 0, '16:00', 'confirmed', 0, 1, 'تصفيف الشعر', 150),
    booking(3, 0, '14:00', 'cancelled', 1, 2, 'مكياج خفيف', 120),
    booking(2, 0, '12:00', 'completed', 3, 2, 'مكياج خفيف', 120),
    booking(1, 0, '10:00', 'completed', 2, 1, 'تصفيف الشعر', 150),
    booking(5, -34, '10:00', 'completed', 2, 1, 'عناية بالشعر', 95),
    booking(6, -110, '10:00', 'completed', 4, 2, 'جل الأظافر', 85),
  ]

  const payment = (id: number, days: number, hour: string, status: string, amount: number,
    payment_method: string, appointment: typeof bookings[number] | null,
    metadata: { source?: 'cashier'; live_mode?: boolean; items?: { name: string; quantity: number }[] } | null = null) => ({
    id: `demo000${id}`, created_at: timestamp(days, hour), status, amount, payment_method, appointment, metadata, currency: 'SAR',
    tap_charge_id: appointment ? `DEMO-ONLINE-${id}` : null,
  })
  const payments = [
    payment(6, 0, '16', 'pending', 150, 'online', bookings[0]),
    payment(5, 0, '15', 'refunded', 120, 'online', bookings[1]),
    payment(4, 0, '14', 'paid', 120, 'online', bookings[2], { live_mode: false }),
    payment(3, 0, '12', 'paid', 150, 'online', bookings[3]),
    payment(2, 0, '11', 'paid', 275, 'card', null, { source: 'cashier', items: [{ name: 'عناية بالشعر', quantity: 1 }, { name: 'مكياج كامل', quantity: 1 }] }),
    payment(1, 0, '10', 'paid', 90, 'cash', null, { source: 'cashier', items: [{ name: 'جل الأظافر', quantity: 1 }] }),
    payment(7, -34, '10', 'paid', 95, 'online', bookings[4]),
  ]

  return { stock, expenses, bookings, customers, payments }
}

export type ReportDemo = ReturnType<typeof createReportDemo>
