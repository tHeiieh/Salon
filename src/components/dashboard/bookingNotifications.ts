'use server'

import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { APPOINTMENT_STATUS_AR } from '@/lib/utils'

type Booking = { id: string; booking_number: string; scheduled_date: string; scheduled_start: string }
type Event = { id: string; booking: Booking; title: string; time: string }

export async function getBookingNotifications() {
  const { tenantId, user, admin } = await getSalonDashboardContext()
  const fields = 'id, booking_number, scheduled_date, scheduled_start' as const
  const [bookings, changes, receipt] = await Promise.all([
    admin.from('appointments').select(`${fields}, created_at`).eq('tenant_id', tenantId)
      .order('created_at', { ascending: false }).limit(20),
    admin.from('appointment_status_history')
      .select(`id, new_status, created_at, booking:appointments!inner(${fields}, tenant_id)`)
      .eq('tenant_id', tenantId).eq('booking.tenant_id', tenantId)
      .or('note.is.null,note.neq.Booking created').order('created_at', { ascending: false }).limit(20),
    admin.from('notifications').select('sent_at').eq('tenant_id', tenantId).eq('user_id', user.id)
      .eq('type', 'booking_inbox_read').order('sent_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (bookings.error || changes.error || receipt.error) throw new Error('تعذر تحميل الإشعارات')
  const events: Event[] = bookings.data.map(booking => ({
    id: booking.id, booking, title: 'حجز جديد', time: booking.created_at,
  }))
  for (const change of changes.data) {
    const booking = Array.isArray(change.booking) ? change.booking[0] : change.booking
    if (booking) events.push({
      id: change.id, booking, time: change.created_at,
      title: `تحديث الحجز · ${APPOINTMENT_STATUS_AR[change.new_status] ?? change.new_status}`,
    })
  }
  // PostgREST returns all timestamps in the same UTC offset, retaining microsecond precision.
  events.sort((a, b) => b.time.localeCompare(a.time))
  const readThrough = receipt.data?.sent_at
  return events.slice(0, 20).map(event => ({ ...event, unread: !readThrough || event.time > readThrough }))
}

export async function markBookingNotificationsRead(eventId: string) {
  const { tenantId, user, admin } = await getSalonDashboardContext()
  // Resolve the displayed event on the server so a stale tab cannot dismiss newer arrivals.
  const [booking, change] = await Promise.all([
    admin.from('appointments').select('created_at').eq('tenant_id', tenantId).eq('id', eventId).maybeSingle(),
    admin.from('appointment_status_history').select('created_at').eq('tenant_id', tenantId).eq('id', eventId).maybeSingle(),
  ])
  const time = booking.data?.created_at ?? change.data?.created_at
  if (!time || booking.error || change.error) throw new Error('تعذر تحديد الإشعار')
  const { error } = await admin.from('notifications').insert({
    tenant_id: tenantId, user_id: user.id, type: 'booking_inbox_read', sent_at: time, is_read: true,
  })
  if (error) throw new Error('تعذر حفظ حالة القراءة')
}
