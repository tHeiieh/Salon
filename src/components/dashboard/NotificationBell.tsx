'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import Link from 'next/link'
import styles from './dashboard.module.css'
import { usePathname } from 'next/navigation'
import { getBookingNotifications, markBookingNotificationsRead } from './bookingNotifications'

export function NotificationBell() {
  const [events, setEvents] = useState<Awaited<ReturnType<typeof getBookingNotifications>>>([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  const pathname = usePathname()
  const unread = events.filter(event => event.unread).length

  const refresh = useCallback(async () => {
    const sequence = ++request.current
    try {
      const feed = await getBookingNotifications()
      if (sequence !== request.current) return
      setEvents(feed)
      setLoaded(true)
      setError('')
    } catch {
      if (sequence === request.current) setError('تعذر تحميل الإشعارات')
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 30000)
    window.addEventListener('focus', refresh)
    return () => { ++request.current; clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [refresh, pathname])

  useEffect(() => {
    if (!open) return
    function dismiss(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  async function markRead() {
    setSaving(true)
    try {
      await markBookingNotificationsRead(events[0].id)
      await refresh()
    } catch {
      setError('تعذر حفظ حالة القراءة')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div ref={container} className={styles.inbox} onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <button className={styles.bell}
        aria-label={`إشعارات الحجوزات، ${unread} غير مقروءة ضمن آخر ٢٠ إشعارًا`} aria-expanded={open}
        onClick={() => { setOpen(!open); if (!open) void refresh() }}>
        <Bell size={17} />
        {unread > 0 && <span className={styles.unread}>{unread}</span>}
      </button>
      {open && (
        <section aria-label="إشعارات الحجوزات" className={styles.inboxPanel}>
          <div className={styles.inboxHeading}>
            <h2 className="font-bold">إشعارات الحجوزات</h2>
            {unread > 0 && <button disabled={saving} className={styles.readAll} onClick={markRead}>تحديد الكل كمقروء</button>}
          </div>
          {error && <p role="alert">{error} <button onClick={refresh}>إعادة المحاولة</button></p>}
          {!error && !events.length && <p className="py-4 text-sm text-gray-500">{loaded ? 'لا توجد إشعارات حجوزات' : 'جارٍ التحميل…'}</p>}
          {events.length > 0 && <p className="mt-1 text-xs text-gray-500">آخر ٢٠ إشعارًا</p>}
          {events.map(event => (
            <Link key={event.id} href={`/dashboard/appointments/${event.booking.id}`} onClick={() => setOpen(false)}
              className={styles.inboxItem} data-unread={event.unread}>
              <strong>{event.title}</strong> <bdi>{event.booking.booking_number}</bdi>
              <div className="text-xs text-gray-600">موعد الخدمة <bdi>{event.booking.scheduled_date} · {event.booking.scheduled_start.slice(0, 5)}</bdi></div>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
