import type { getBookingNotifications } from './bookingNotifications'
import { APPOINTMENT_STATUS_AR } from '@/lib/utils'

export type NotificationFeed = Awaited<ReturnType<typeof getBookingNotifications>>
export type BookingNotification = NotificationFeed['events'][number]
export const bookingNotificationsChanged = 'booking-notifications-changed'

export function bookingNotificationTitle(event: BookingNotification) {
  if (event.kind === 'booking') return 'حجز جديد'
  return ({
    confirmed: 'تم تأكيد الحجز', cancelled: 'تم إلغاء الحجز', rejected: 'تم رفض الحجز',
    completed: 'اكتملت الخدمة', assigned: 'تم تعيين الأخصائية', no_show: 'العميل لم يحضر',
  } as Record<string, string>)[event.status] || `تحديث الحجز · ${APPOINTMENT_STATUS_AR[event.status] ?? event.status}`
}

const eventDateFormat = new Intl.DateTimeFormat('ar-SA', {
  timeZone: 'Asia/Riyadh', calendar: 'gregory', dateStyle: 'medium', timeStyle: 'short',
})

export function notificationDateTime(time: string) {
  return eventDateFormat.format(new Date(time))
}
