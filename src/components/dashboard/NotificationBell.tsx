'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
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
  const booking = useSearchParams().get('booking')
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
  }, [refresh, pathname, booking])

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
    <div ref={container} className="relative" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <button className="relative grid h-9 w-9 place-items-center rounded-lg bg-gray-100 text-gray-700"
        aria-label={`إشعارات الحجوزات، ${unread} غير مقروءة ضمن آخر ٢٠ إشعارًا`} aria-expanded={open}
        onClick={() => { setOpen(!open); if (!open) void refresh() }}>
        <Bell size={17} />
        {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{unread}</span>}
      </button>
      {open && (
        <section aria-label="إشعارات الحجوزات" className="absolute left-0 top-11 z-50 max-h-[65vh] w-[min(320px,80vw)] overflow-auto rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">إشعارات الحجوزات</h2>
            {unread > 0 && <button disabled={saving} className="text-xs text-[#985f56]" onClick={markRead}>تحديد الكل كمقروء</button>}
          </div>
          {error && <p role="alert">{error} <button onClick={refresh}>إعادة المحاولة</button></p>}
          {!error && !events.length && <p className="py-4 text-sm text-gray-500">{loaded ? 'لا توجد إشعارات حجوزات' : 'جارٍ التحميل…'}</p>}
          {events.length > 0 && <p className="mt-1 text-xs text-gray-500">آخر ٢٠ إشعارًا</p>}
          {events.map(event => (
            <Link key={event.id} href={`/dashboard/appointments?booking=${event.booking.id}`} onClick={() => setOpen(false)}
              className={`mt-2 block rounded-lg p-2 text-sm ${event.unread ? 'bg-[#faf1ef]' : 'bg-gray-50'}`}>
              <strong>{event.title}</strong> <bdi>{event.booking.booking_number}</bdi>
              <div className="text-xs text-gray-600">موعد الخدمة <bdi>{event.booking.scheduled_date} · {event.booking.scheduled_start.slice(0, 5)}</bdi></div>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
