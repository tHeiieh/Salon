import { getBookingNotifications } from '@/components/dashboard/bookingNotifications'
import { NotificationsClient } from './NotificationsClient'

export default async function NotificationsPage() {
  return <NotificationsClient initial={await getBookingNotifications()} />
}
