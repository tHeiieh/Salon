'use server'

import { z } from 'zod'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'

const pageSize = 20
const filters = z.enum(['all', 'unread', 'booking', 'status'])
const cursorSchema = z.object({ id: z.guid(), time: z.iso.datetime({ offset: true }) })
const bookingFields = 'id, booking_number, scheduled_date, scheduled_start, scheduled_end, status, final_price, payment_method, payment_status, customer:customers(name), employee:employees(name_ar), services:appointment_services(service_name_ar)' as const
const skipBookingCreation = 'note.is.null,note.neq.Booking created'
const historyFields = `id, created_at, new_status, old_status, booking:appointments!inner(${bookingFields}, tenant_id)` as const

type Context = Awaited<ReturnType<typeof getSalonDashboardContext>>
type Filter = z.infer<typeof filters>
type Cursor = z.infer<typeof cursorSchema>

async function readEvents({ tenantId, admin }: Context, filter: Filter, cursor: Cursor | null, after?: string) {
  let bookings = admin.from('appointments').select(`${bookingFields}, created_at`).eq('tenant_id', tenantId)
  let changes = admin.from('appointment_status_history').select(historyFields)
    .eq('tenant_id', tenantId).eq('booking.tenant_id', tenantId).or(skipBookingCreation)

  if (cursor) {
    const older = `created_at.lt.${cursor.time},and(created_at.eq.${cursor.time},id.lt.${cursor.id})`
    bookings = bookings.or(older)
    changes = changes.or(older)
  }
  if (after) {
    bookings = bookings.gt('created_at', after)
    changes = changes.gt('created_at', after)
  }

  const [created, updated] = await Promise.all([
    filter === 'status' ? null : bookings.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1),
    filter === 'booking' ? null : changes.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1),
  ])
  if (created?.error || updated?.error) throw new Error('تعذّر تحميل الإشعارات')

  const newEvents = (created?.data ?? []).map(booking => ({
    id: booking.id as string, time: booking.created_at as string, kind: 'booking' as const,
    booking, status: booking.status as string, oldStatus: null,
  }))
  const statusEvents = (updated?.data ?? []).flatMap(change => {
    const booking = Array.isArray(change.booking) ? change.booking[0] : change.booking
    return booking ? [{
      id: change.id as string, time: change.created_at as string, kind: 'status' as const,
      booking, status: change.new_status as string, oldStatus: change.old_status as string | null,
    }] : []
  })
  // PostgREST emits UTC timestamps with microsecond precision. IDs break ties consistently with the query order.
  return [...newEvents, ...statusEvents].sort((a, b) => b.time.localeCompare(a.time) || b.id.localeCompare(a.id))
}

export async function getBookingNotifications(filter: Filter = 'all', cursor: Cursor | null = null) {
  const context = await getSalonDashboardContext()
  const { admin, tenantId, user } = context
  const mode = filters.parse(filter)
  const position = cursorSchema.nullable().parse(cursor)
  const receipts = () => admin.from('notifications').select('sent_at, data')
    .eq('tenant_id', tenantId).eq('user_id', user.id)

  const { data: watermark, error: watermarkError } = await receipts().eq('type', 'booking_inbox_read')
    .not('sent_at', 'is', null).order('sent_at', { ascending: false }).limit(1).maybeSingle()
  if (watermarkError) throw new Error('تعذّر تحميل حالة القراءة')
  const after = watermark?.sent_at as string | undefined
  const results = await readEvents(context, mode, position, mode === 'unread' ? after : undefined)
  const shown = results.slice(0, pageSize)
  const last = shown.at(-1)
  const next = last && results.length > pageSize ? { id: last.id, time: last.time } : null

  const unreadCandidates = shown.filter(event => !after || event.time > after)
  const read = new Set<string>()
  if (unreadCandidates.length) {
    const { data, error } = await receipts().eq('type', 'booking_event_read')
      .in('data->>event_id', unreadCandidates.map(event => event.id))
    if (error) throw new Error('تعذّر تحميل حالة القراءة')
    for (const row of data ?? []) read.add(row.data.event_id)
  }

  const events = shown.map(event => ({
    ...event, unread: (!after || event.time > after) && !read.has(event.id),
  }))
  return { events: mode === 'unread' ? events.filter(event => event.unread) : events, next }
}

export async function markBookingNotificationRead(eventId: string, kind: 'booking' | 'status') {
  const { admin, tenantId, user } = await getSalonDashboardContext()
  const id = z.guid().parse(eventId)
  const source = z.enum(['booking', 'status']).parse(kind)
  const query = source === 'booking'
    ? admin.from('appointments').select('created_at')
    : admin.from('appointment_status_history').select('created_at, booking:appointments!inner(tenant_id)')
      .eq('booking.tenant_id', tenantId).or(skipBookingCreation)
  const { data, error } = await query.eq('tenant_id', tenantId).eq('id', id).maybeSingle()
  if (error || !data) throw new Error('تعذّر العثور على الإشعار')

  // A user's receipt is independent of other staff members and is reused on every browser.
  const existing = await admin.from('notifications').select('id').eq('tenant_id', tenantId).eq('user_id', user.id)
    .eq('type', 'booking_event_read').eq('data->>event_id', id).limit(1).maybeSingle()
  if (existing.error) throw new Error('تعذّر حفظ حالة القراءة')
  if (existing.data) return
  const saved = await admin.from('notifications').insert({
    tenant_id: tenantId, user_id: user.id, type: 'booking_event_read', sent_at: data.created_at,
    data: { event_id: id }, is_read: true,
  })
  if (saved.error) throw new Error('تعذّر حفظ حالة القراءة')
}

export async function markAllBookingNotificationsRead() {
  const context = await getSalonDashboardContext()
  const { admin, tenantId, user } = context
  const [latest] = await readEvents(context, 'all', null)
  if (!latest) return null
  const { error } = await admin.from('notifications').insert({
    tenant_id: tenantId, user_id: user.id, type: 'booking_inbox_read', sent_at: latest.time, is_read: true,
  })
  if (error) throw new Error('تعذّر حفظ حالة القراءة')
  return latest.time
}
