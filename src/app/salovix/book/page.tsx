'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Calendar, Clock, CreditCard, Smartphone, Check, ArrowRight, LayoutDashboard } from 'lucide-react'

interface Service {
  id: string
  name: string
  category: 'hair' | 'nails' | 'makeup' | 'skincare'
  categoryLabel: string
  price: number
  duration: number
}

interface Specialist {
  id: string
  name: string
  specialty: 'hair' | 'nails' | 'makeup' | 'skincare'
  specialtyLabel: string
  workingDays: number[]
  startHour: string
  endHour: string
}

const SERVICES: Service[] = [
  { id: 's1', name: 'قص وتصفيف شعر', category: 'hair', categoryLabel: 'شعر', price: 180, duration: 60 },
  { id: 's2', name: 'صبغة وكيراتين', category: 'hair', categoryLabel: 'شعر', price: 420, duration: 120 },
  { id: 's3', name: 'مانيكير وباديكير جل', category: 'nails', categoryLabel: 'أظافر', price: 150, duration: 45 },
  { id: 's4', name: 'مكياج سهرة ناعم', category: 'makeup', categoryLabel: 'مكياج', price: 350, duration: 75 },
  { id: 's5', name: 'تنظيف بشرة عميق', category: 'skincare', categoryLabel: 'بشرة', price: 240, duration: 60 },
]

const SPECIALISTS: Specialist[] = [
  { id: 'e1', name: 'سارة العتيبي', specialty: 'hair', specialtyLabel: 'أخصائية شعر', workingDays: [0, 1, 2, 3, 4], startHour: '10:00', endHour: '18:00' },
  { id: 'e2', name: 'نورة القحطاني', specialty: 'hair', specialtyLabel: 'أخصائية شعر', workingDays: [2, 3, 4, 5, 6], startHour: '12:00', endHour: '20:00' },
  { id: 'e3', name: 'ريم الدوسري', specialty: 'nails', specialtyLabel: 'أخصائية أظافر', workingDays: [0, 1, 3, 4, 6], startHour: '10:00', endHour: '19:00' },
  { id: 'e4', name: 'لمى الشمري', specialty: 'makeup', specialtyLabel: 'خبيرة مكياج', workingDays: [1, 2, 4, 5, 6], startHour: '13:00', endHour: '21:00' },
  { id: 'e5', name: 'شهد الحربي', specialty: 'skincare', specialtyLabel: 'أخصائية بشرة', workingDays: [0, 2, 3, 4, 5], startHour: '10:00', endHour: '18:00' },
]

const TIME_SLOTS = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '19:00']

export default function SalovixBookPage() {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'hair' | 'nails' | 'makeup' | 'skincare'>('all')
  const [selectedService, setSelectedService] = useState<Service | null>(SERVICES[0])
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().split('T')[0])
  const [selectedSpecialist, setSelectedSpecialist] = useState<Specialist | null>(null)
  const [selectedTime, setSelectedTime] = useState<string>('14:30')
  const [paymentMethod, setPaymentMethod] = useState<'apple_pay' | 'mada'>('apple_pay')
  const [bookingConfirmed, setBookingConfirmed] = useState(false)

  const dayOfWeek = new Date(selectedDate).getDay()
  const filteredServices = selectedCategory === 'all' ? SERVICES : SERVICES.filter(s => s.category === selectedCategory)

  const availableSpecialists = SPECIALISTS.filter(sp => {
    const matchesSpecialty = selectedService ? sp.specialty === selectedService.category : true
    const worksOnDay = sp.workingDays.includes(dayOfWeek)
    return matchesSpecialty && worksOnDay
  })

  return (
    <div dir="rtl" style={{ minHeight: '100vh', backgroundColor: '#f7f0ef', color: '#4a3330', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <header style={{
        background: 'linear-gradient(135deg, #a67c76 0%, #a67c76 100%)',
        color: '#ffffff',
        padding: '16px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/salovix" style={{ color: '#ffffff', fontSize: 20, fontWeight: 900, textDecoration: 'none', letterSpacing: '-0.03em' }}>
            SALOVIX
          </Link>
          <span style={{ fontSize: 12, opacity: 0.9 }}>/ حجز موعد</span>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Link href="/salovix/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
            <LayoutDashboard size={14} /> لوحة التحكم
          </Link>
          <Link href="/salovix" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, backgroundColor: '#ffffff', color: '#a67c76', fontSize: 12, fontWeight: 800, textDecoration: 'none' }}>
            <ArrowRight size={14} /> الرئيسية
          </Link>
        </div>
      </header>

      <main style={{ maxWidth: 920, margin: '0 auto', padding: '32px 16px' }}>
        <div style={{ backgroundColor: '#ffffff', borderRadius: 20, padding: 28, border: '1px solid #e0c5c0', boxShadow: '0 8px 30px rgba(166, 124, 118, 0.1)' }}>
          {bookingConfirmed ? (
            <div style={{ textAlign: 'center', padding: 32 }}>
              <div style={{ width: 56, height: 56, borderRadius: '50%', margin: '0 auto 14px', background: 'linear-gradient(135deg, #d9aeb1, #a67c76)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Check size={28} />
              </div>
              <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 900, color: '#a67c76' }}>تم تأكيد الحجز التجريبي بنجاح!</h2>
              <p style={{ margin: '0 0 18px', fontSize: 14, color: '#52525b' }}>
                الخدمة: <strong>{selectedService?.name}</strong> • المتخصصة: <strong>{selectedSpecialist?.name || 'أي متخصصة متاحة'}</strong> • الموعد: <strong>{selectedDate} ({selectedTime})</strong>
              </p>
              <p style={{ margin: '0 0 22px', fontSize: 13, color: '#a67c76', fontWeight: 700 }}>
                طريقة الدفع: {paymentMethod === 'apple_pay' ? 'Apple Pay (تجريبي)' : 'بطاقة مدى (تجريبي)'}
              </p>
              <button
                onClick={() => setBookingConfirmed(false)}
                style={{ padding: '12px 28px', borderRadius: 999, border: 'none', background: 'linear-gradient(135deg, #d9aeb1, #a67c76)', color: '#ffffff', fontSize: 14, fontWeight: 900, cursor: 'pointer' }}
              >
                حجز موعد آخر
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div>
                <h2 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, color: '#a67c76' }}>1. اختاري الخدمة</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'hair', label: 'شعر' },
                    { id: 'nails', label: 'أظافر' },
                    { id: 'makeup', label: 'مكياج' },
                    { id: 'skincare', label: 'بشرة' },
                  ].map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => { setSelectedCategory(cat.id as typeof selectedCategory); setSelectedSpecialist(null) }}
                      style={{
                        padding: '6px 14px', borderRadius: 999, border: '1px solid #d8b8b2', cursor: 'pointer',
                        backgroundColor: selectedCategory === cat.id ? '#a67c76' : '#e0c5c0',
                        color: selectedCategory === cat.id ? '#ffffff' : '#52525b',
                        fontSize: 12, fontWeight: 700,
                      }}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                  {filteredServices.map(svc => {
                    const active = selectedService?.id === svc.id
                    return (
                      <button
                        key={svc.id}
                        onClick={() => { setSelectedService(svc); setSelectedSpecialist(null) }}
                        style={{
                          textAlign: 'right', padding: 14, borderRadius: 14, cursor: 'pointer',
                          border: active ? '2px solid #a67c76' : '1px solid #d8b8b2',
                          backgroundColor: active ? '#f7f0ef' : '#ffffff', color: '#18181b',
                        }}
                      >
                        <div style={{ fontSize: 14, fontWeight: 800 }}>{svc.name}</div>
                        <div style={{ fontSize: 12, color: '#71717a', marginTop: 4 }}>{svc.categoryLabel} • {svc.duration} دقيقة</div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: '#a67c76', marginTop: 6 }}>{svc.price} ر.س</div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <h2 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, color: '#a67c76' }}>2. الموعد والمتخصصة (حسب التخصص والدوام)</h2>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#52525b' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Calendar size={14} /> التاريخ</span>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={e => { setSelectedDate(e.target.value); setSelectedSpecialist(null) }}
                      style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', backgroundColor: '#e0c5c0', color: '#18181b', fontSize: 13 }}
                    />
                  </label>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#52525b', marginBottom: 6 }}>
                      <Clock size={14} /> الوقت
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {TIME_SLOTS.map(t => (
                        <button
                          key={t}
                          onClick={() => setSelectedTime(t)}
                          style={{
                            padding: '7px 12px', borderRadius: 10, border: '1px solid #d8b8b2', cursor: 'pointer',
                            backgroundColor: selectedTime === t ? '#a67c76' : '#e0c5c0',
                            color: selectedTime === t ? '#ffffff' : '#18181b',
                            fontSize: 12, fontWeight: 700,
                          }}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {availableSpecialists.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#a67c76', margin: 0 }}>لا توجد متخصصة متاحة لهذا التخصص في اليوم المحدد.</p>
                ) : (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {availableSpecialists.map(sp => {
                      const active = selectedSpecialist?.id === sp.id
                      return (
                        <button
                          key={sp.id}
                          onClick={() => setSelectedSpecialist(sp)}
                          style={{
                            padding: '10px 14px', borderRadius: 12, cursor: 'pointer',
                            border: active ? '2px solid #a67c76' : '1px solid #d8b8b2',
                            backgroundColor: active ? '#f7f0ef' : '#ffffff', color: '#18181b', textAlign: 'right',
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 800 }}>{sp.name}</div>
                          <div style={{ fontSize: 11, color: '#71717a' }}>{sp.specialtyLabel} ({sp.startHour} - {sp.endHour})</div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div>
                <h2 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 800, color: '#a67c76' }}>3. الدفع (Apple Pay / مدى فقط)</h2>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                  <button
                    onClick={() => setPaymentMethod('apple_pay')}
                    style={{
                      flex: 1, minWidth: 180, padding: 14, borderRadius: 12, cursor: 'pointer',
                      border: paymentMethod === 'apple_pay' ? '2px solid #a67c76' : '1px solid #d8b8b2',
                      backgroundColor: paymentMethod === 'apple_pay' ? '#f7f0ef' : '#ffffff', color: '#18181b', display: 'flex', alignItems: 'center', gap: 10,
                    }}
                  >
                    <Smartphone size={18} color="#a67c76" />
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 14, fontWeight: 800 }}>Apple Pay</div>
                      <div style={{ fontSize: 11, color: '#71717a' }}>الدفع السريع عبر آبل باي</div>
                    </div>
                  </button>
                  <button
                    onClick={() => setPaymentMethod('mada')}
                    style={{
                      flex: 1, minWidth: 180, padding: 14, borderRadius: 12, cursor: 'pointer',
                      border: paymentMethod === 'mada' ? '2px solid #a67c76' : '1px solid #d8b8b2',
                      backgroundColor: paymentMethod === 'mada' ? '#f7f0ef' : '#ffffff', color: '#18181b', display: 'flex', alignItems: 'center', gap: 10,
                    }}
                  >
                    <CreditCard size={18} color="#a67c76" />
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 14, fontWeight: 800 }}>بطاقة مدى</div>
                      <div style={{ fontSize: 11, color: '#71717a' }}>مدى، فيزا، ماستركارد</div>
                    </div>
                  </button>
                </div>
                <button
                  onClick={() => setBookingConfirmed(true)}
                  disabled={!selectedService}
                  style={{
                    width: '100%', padding: '14px 20px', borderRadius: 999, border: 'none',
                    background: 'linear-gradient(135deg, #a67c76, #a67c76)', color: '#ffffff', fontSize: 15, fontWeight: 900, cursor: 'pointer',
                  }}
                >
                  تأكيد الحجز التجريبي • {selectedService?.price ?? 0} ر.س
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
