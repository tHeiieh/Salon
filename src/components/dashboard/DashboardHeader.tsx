'use client'

import { NotificationBell } from './NotificationBell'
import { format } from 'date-fns'
import { ar } from 'date-fns/locale'

interface Props {
  userProfile: { name_ar?: string; name_en?: string; avatar_url?: string }
}

export function DashboardHeader({ userProfile }: Props) {
  const today = format(new Date(), 'EEEE، d MMMM', { locale: ar })

  return (
    <header
      style={{
        height: 64,
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #f0f0f0',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      <div>
        <p style={{ fontSize: 12, color: '#999', margin: 0 }}>{today}</p>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: '#1a1a1a', margin: 0 }}>
          مرحباً، {userProfile.name_ar || 'المدير'}
        </h2>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <NotificationBell />
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          backgroundImage: 'linear-gradient(135deg, #C2847A 0%, #D4A96A 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'default',
        }}>
          {(userProfile.name_ar || 'م').charAt(0)}
        </div>
      </div>
    </header>
  )
}
