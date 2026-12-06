'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bell, CalendarPlus, RefreshCw } from 'lucide-react'
import { APPOINTMENT_STATUS_AR, formatCurrency } from '@/lib/utils'
import { getBookingNotifications, markAllBookingNotificationsRead, markBookingNotificationRead } from '@/components/dashboard/bookingNotifications'
import {
  bookingNotificationTitle, bookingNotificationsChanged, notificationDateTime,
  type BookingNotification, type NotificationFeed,
} from '@/components/dashboard/bookingNotificationText'
import styles from './notifications.module.css'

type Filter = NonNullable<Parameters<typeof getBookingNotifications>[0]>
const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'unread', label: 'غير المقروءة' },
  { value: 'booking', label: 'الحجوزات الجديدة' },
  { value: 'status', label: 'تحديثات الحجوزات' },
]
const paymentMethods: Record<string, string> = { cash: 'نقدًا', online: 'إلكتروني', deposit: 'عربون' }
const paymentStatuses: Record<string, string> = {
  pending: 'قيد الدفع', paid: 'مدفوع', partial: 'مدفوع جزئيًا', refunded: 'مسترد', failed: 'فشل الدفع',
}

function NotificationCard({ event, busy, onRead }: {
  event: BookingNotification
  busy: boolean
  onRead: () => void
}) {
  const booking = event.booking
  const customer = Array.isArray(booking.customer) ? booking.customer[0] : booking.customer
  const employee = Array.isArray(booking.employee) ? booking.employee[0] : booking.employee
  const services = (booking.services ?? []).map((service: { service_name_ar: string }) => service.service_name_ar).join('، ')
  const status = APPOINTMENT_STATUS_AR[event.status] ?? event.status
  const oldStatus = event.oldStatus && (APPOINTMENT_STATUS_AR[event.oldStatus] ?? event.oldStatus)
  const Icon = event.kind === 'booking' ? CalendarPlus : Bell

  return (
    <article className={styles.card} data-unread={event.unread}>
      <header className={styles.cardHeader}>
        <span className={styles.icon}><Icon size={18} aria-hidden="true" /></span>
        <div className={styles.cardTitle}>
          <h2>{bookingNotificationTitle(event)}</h2>
          <bdi>{booking.booking_number}</bdi>
        </div>
        {event.unread && <span className={styles.badge}>غير مقروء</span>}
        <time dateTime={event.time}>{notificationDateTime(event.time)}</time>
      </header>
      <dl className={styles.details}>
        <div><dt>العميل</dt><dd>{customer?.name || '—'}</dd></div>
        <div><dt>الموظفة</dt><dd>{employee?.name_ar || 'لم تُعيّن بعد'}</dd></div>
        <div><dt>الخدمات</dt><dd>{services || '—'}</dd></div>
        <div><dt>موعد الحجز</dt><dd><bdi>{booking.scheduled_date} · {booking.scheduled_start.slice(0, 5)}–{booking.scheduled_end.slice(0, 5)}</bdi></dd></div>
        <div><dt>{event.kind === 'status' ? 'الحالة بعد التحديث' : 'حالة الحجز الحالية'}</dt><dd>{oldStatus ? `${status} (كانت ${oldStatus})` : status}</dd></div>
        <div><dt>الدفع الحالي</dt>
          <dd>{formatCurrency(Number(booking.final_price))} · {paymentMethods[booking.payment_method] || '—'} · {paymentStatuses[booking.payment_status] || '—'}</dd>
        </div>
      </dl>
      <footer className={styles.cardActions}>
        <Link href={`/dashboard/appointments/${booking.id}`}>فتح الحجز</Link>
        {event.unread && <button type="button" onClick={onRead} disabled={busy}>تحديد كمقروء</button>}
      </footer>
    </article>
  )
}

export function NotificationsClient({ initial }: { initial: NotificationFeed }) {
  const [feed, setFeed] = useState(initial)
  const [filter, setFilter] = useState<Filter>('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load(mode: Filter, append = false) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await getBookingNotifications(mode, append ? feed.next : null)
      setFeed(append ? { events: [...feed.events, ...result.events], next: result.next } : result)
      setFilter(mode)
    } catch {
      setError('تعذّر تحميل الإشعارات. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  async function markRead(event?: BookingNotification) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      let through: string | null = null
      if (event) await markBookingNotificationRead(event.id, event.kind)
      else through = await markAllBookingNotificationsRead()

      setFeed(current => {
        const events = current.events.map(entry => (
          entry.id === event?.id || (through && entry.time <= through) ? { ...entry, unread: false } : entry
        ))
        return { ...current, events: filter === 'unread' ? events.filter(entry => entry.unread) : events }
      })
      setNotice(event ? 'تم تحديد الإشعار كمقروء.' : 'تم تحديد الإشعارات كمقروءة.')
      window.dispatchEvent(new Event(bookingNotificationsChanged))
    } catch {
      setError('تعذّر حفظ حالة القراءة. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page} aria-busy={busy}>
      <header className={styles.heading}>
        <h1>إشعارات الحجوزات</h1>
        <div className={styles.actions}>
          <button type="button" onClick={() => load(filter)} disabled={busy}><RefreshCw size={15} aria-hidden="true" />تحديث</button>
          <button type="button" onClick={() => markRead()} disabled={busy}>تحديد الكل كمقروء</button>
        </div>
      </header>
      <div className={styles.filters} role="group" aria-label="عرض الإشعارات">
        {filters.map(option => (
          <button key={option.value} type="button" aria-pressed={filter === option.value}
            disabled={busy} onClick={() => load(option.value)}>{option.label}</button>
        ))}
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!feed.events.length && (
        <p className={styles.empty}>{feed.next ? 'لا توجد إشعارات مطابقة في هذه الدفعة.' : filter === 'unread' ? 'لا توجد إشعارات غير مقروءة.' : 'لا توجد إشعارات في هذا القسم.'}</p>
      )}
      <div className={styles.feed}>
        {feed.events.map(event => <NotificationCard key={event.id} event={event} busy={busy} onRead={() => markRead(event)} />)}
      </div>
      {feed.next && <button className={styles.more} type="button" onClick={() => load(filter, true)} disabled={busy}>عرض إشعارات أقدم</button>}
    </div>
  )
}
