import { Boxes, CalendarDays, CreditCard, Receipt, TrendingUp, UsersRound } from 'lucide-react'

export const reportsPath = '/dashboard/reports'

export const reports = {
  stock: { title: 'المخزون', description: 'الكميات الحالية والأصناف الناقصة وقيمة المخزون.', icon: Boxes, action: '/dashboard/stock' },
  expenses: { title: 'المصروفات', description: 'بنود الصرف والجهات والمبالغ المدفوعة والمستحقة.', icon: Receipt, action: '/dashboard/expenses' },
  payments: { title: 'المدفوعات', description: 'سجل عمليات الدفع وطرق الدفع وحالة كل عملية.', icon: CreditCard, action: '/dashboard/payments' },
  bookings: { title: 'الحجوزات', description: 'المواعيد حسب الأخصائية والحالة والخدمات المطلوبة.', icon: CalendarDays, action: '/dashboard/appointments' },
  customers: { title: 'العملاء', description: 'العملاء الجدد والحاليون وغير النشطين.', icon: UsersRound, action: '/dashboard/customers' },
  revenue: { title: 'الإيرادات', description: 'المبالغ المحصّلة من نقاط البيع والدفع الإلكتروني.', icon: TrendingUp, action: '/dashboard/cashier' },
} as const

export type ReportKind = keyof typeof reports
export type SearchParams = Record<string, string | string[] | undefined>

export function reportHref(path: string, demo: boolean) {
  return demo ? `${path}?demo=1` : path
}

export function isReportKind(value: string): value is ReportKind {
  return Object.hasOwn(reports, value)
}
