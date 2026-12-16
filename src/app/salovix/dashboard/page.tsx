'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Users, Package, Calendar, ArrowRight, Receipt, Scissors, Sparkles, Plus, Search } from 'lucide-react'

interface SalovixUser {
  id: string
  name: string
  phone: string
  email: string
  createdAt: string
}

interface ReservationRow {
  id: string
  customer: string
  service: string
  specialist: string
  date: string
  time: string
  amount: number
  payment: 'Apple Pay' | 'بطاقة مدى'
  status: 'confirmed' | 'completed' | 'cancelled'
}

interface SpecialistRow {
  id: string
  name: string
  specialty: string
  days: string
  hours: string
  active: boolean
}

interface ServiceRow {
  id: string
  name: string
  category: string
  price: number
  duration: number
}

interface StockRow {
  id: string
  name: string
  quantity: number
  unit: string
  price: number
}

const INITIAL_RESERVATIONS: ReservationRow[] = [
  { id: 'r1', customer: 'أمل السبيعي', service: 'قص وتصفيف شعر', specialist: 'سارة العتيبي', date: '2026-12-16', time: '14:30', amount: 180, payment: 'Apple Pay', status: 'confirmed' },
  { id: 'r2', customer: 'مها الشهري', service: 'مكياج سهرة ناعم', specialist: 'لمى الشمري', date: '2026-12-16', time: '16:00', amount: 350, payment: 'بطاقة مدى', status: 'completed' },
  { id: 'r3', customer: 'دانة الحربي', service: 'مانيكير وباديكير جل', specialist: 'ريم الدوسري', date: '2026-12-17', time: '11:30', amount: 150, payment: 'Apple Pay', status: 'confirmed' },
]

const INITIAL_SPECIALISTS: SpecialistRow[] = [
  { id: 'e1', name: 'سارة العتيبي', specialty: 'شعر', days: 'الأحد - الخميس', hours: '10:00 - 18:00', active: true },
  { id: 'e2', name: 'نورة القحطاني', specialty: 'شعر', days: 'الثلاثاء - السبت', hours: '12:00 - 20:00', active: true },
  { id: 'e3', name: 'ريم الدوسري', specialty: 'أظافر', days: 'الأحد، الإثنين، الأربعاء، الخميس، السبت', hours: '10:00 - 19:00', active: true },
  { id: 'e4', name: 'لمى الشمري', specialty: 'مكياج', days: 'الإثنين، الثلاثاء، الخميس - السبت', hours: '13:00 - 21:00', active: true },
  { id: 'e5', name: 'شهد الحربي', specialty: 'بشرة', days: 'الأحد، الثلاثاء - الجمعة', hours: '10:00 - 18:00', active: true },
]

const INITIAL_SERVICES: ServiceRow[] = [
  { id: 's1', name: 'قص وتصفيف شعر', category: 'شعر', price: 180, duration: 60 },
  { id: 's2', name: 'صبغة وكيراتين', category: 'شعر', price: 420, duration: 120 },
  { id: 's3', name: 'مانيكير وباديكير جل', category: 'أظافر', price: 150, duration: 45 },
  { id: 's4', name: 'مكياج سهرة ناعم', category: 'مكياج', price: 350, duration: 75 },
  { id: 's5', name: 'تنظيف بشرة عميق', category: 'بشرة', price: 240, duration: 60 },
]

const INITIAL_STOCK: StockRow[] = [
  { id: 'st1', name: 'شامبو كيراتين', quantity: 24, unit: 'عبوة', price: 85 },
  { id: 'st2', name: 'سيروم أرغان للشعر', quantity: 15, unit: 'زجاجة', price: 120 },
  { id: 'st3', name: 'طلاء أظافر جل وردي', quantity: 30, unit: 'قطعة', price: 45 },
]

export default function SalovixDashboardPage() {
  const [tab, setTab] = useState<'users' | 'reservations' | 'specialists' | 'services' | 'stock'>('users')
  const [users, setUsers] = useState<SalovixUser[]>([])
  const [userSearch, setUserSearch] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(true)

  const [reservations, setReservations] = useState<ReservationRow[]>(INITIAL_RESERVATIONS)
  const [specialists, setSpecialists] = useState<SpecialistRow[]>(INITIAL_SPECIALISTS)
  const [services, setServices] = useState<ServiceRow[]>(INITIAL_SERVICES)
  const [newSvcName, setNewSvcName] = useState('')
  const [newSvcCat, setNewSvcCat] = useState('شعر')
  const [newSvcPrice, setNewSvcPrice] = useState('')

  const [stock, setStock] = useState<StockRow[]>(INITIAL_STOCK)
  const [billItemId, setBillItemId] = useState<string>(INITIAL_STOCK[0].id)
  const [billQty, setBillQty] = useState<string>('1')
  const [billMsg, setBillMsg] = useState<string | null>(null)
  const [newStockName, setNewStockName] = useState('')
  const [newStockQty, setNewStockQty] = useState('')
  const [newStockPrice, setNewStockPrice] = useState('')

  useEffect(() => {
    fetch('/api/salovix/users')
      .then(r => r.json())
      .then(d => setUsers(d.users || []))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false))
  }, [])

  function handleStockBill(e: React.FormEvent) {
    e.preventDefault()
    setBillMsg(null)
    const qty = Number(billQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      setBillMsg('أدخل كمية صحيحة أكبر من صفر')
      return
    }
    const target = stock.find(s => s.id === billItemId)
    if (!target) return
    if (target.quantity < qty) {
      setBillMsg(`الكمية المتوفرة (${target.quantity}) أقل من المطلوب`)
      return
    }
    setStock(prev => prev.map(s => s.id === billItemId ? { ...s, quantity: s.quantity - qty } : s))
    setBillMsg(`تم خصم ${qty} ${target.unit} من "${target.name}" وتحديث المخزون فوراً.`)
  }

  function handleAddService(e: React.FormEvent) {
    e.preventDefault()
    if (!newSvcName.trim() || !newSvcPrice) return
    setServices(prev => [{ id: `s_${Date.now()}`, name: newSvcName.trim(), category: newSvcCat, price: Number(newSvcPrice), duration: 60 }, ...prev])
    setNewSvcName('')
    setNewSvcPrice('')
  }

  function handleAddStock(e: React.FormEvent) {
    e.preventDefault()
    if (!newStockName.trim() || !newStockQty || !newStockPrice) return
    setStock(prev => [{ id: `st_${Date.now()}`, name: newStockName.trim(), quantity: Number(newStockQty), unit: 'قطعة', price: Number(newStockPrice) }, ...prev])
    setNewStockName('')
    setNewStockQty('')
    setNewStockPrice('')
  }

  const totalRevenue = reservations.filter(r => r.status !== 'cancelled').reduce((sum, r) => sum + r.amount, 0)
  const filteredUsers = users.filter(u =>
    !userSearch.trim() || u.name.includes(userSearch) || u.phone.includes(userSearch) || u.email.toLowerCase().includes(userSearch.toLowerCase())
  )

  const cardStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    border: '1px solid #e0c5c0',
    padding: 20,
    boxShadow: '0 6px 24px rgba(166, 124, 118, 0.07)',
  }

  return (
    <div dir="rtl" style={{ minHeight: '100vh', backgroundColor: '#f7f0ef', color: '#4a3330', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <header style={{
        background: 'linear-gradient(135deg, #c29b95 0%, #a67c76 100%)',
        color: '#ffffff',
        padding: '16px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 900, letterSpacing: '-0.03em' }}>SALOVIX DASHBOARD</div>
          <div style={{ fontSize: 11, opacity: 0.9, fontWeight: 600 }}>نظام إدارة الصالون المتكامل</div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Link href="/salovix/book" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff', fontSize: 12, fontWeight: 800, textDecoration: 'none' }}>
            صفحة الحجز
          </Link>
          <Link href="/salovix" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 999, backgroundColor: '#ffffff', color: '#a67c76', fontSize: 12, fontWeight: 800, textDecoration: 'none' }}>
            <ArrowRight size={14} /> الرئيسية
          </Link>
        </div>
      </header>

      <main style={{ maxWidth: 1060, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a67c76', fontSize: 12, fontWeight: 800 }}>
              <Users size={15} /> المستخدمون المسجلون
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6 }}>{users.length}</div>
          </div>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a67c76', fontSize: 12, fontWeight: 800 }}>
              <Calendar size={15} /> الحجوزات
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6 }}>{reservations.length}</div>
          </div>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a67c76', fontSize: 12, fontWeight: 800 }}>
              <Sparkles size={15} /> الإيرادات
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6 }}>{totalRevenue} ر.س</div>
          </div>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a67c76', fontSize: 12, fontWeight: 800 }}>
              <Package size={15} /> أصناف المخزون
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6 }}>{stock.length}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'users', label: `المستخدمون (${users.length})` },
            { id: 'reservations', label: `الحجوزات (${reservations.length})` },
            { id: 'specialists', label: `المتخصصات (${specialists.length})` },
            { id: 'services', label: `الخدمات (${services.length})` },
            { id: 'stock', label: `المخزون وفاتورة الدفع (${stock.length})` },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              style={{
                padding: '9px 18px', borderRadius: 999, border: '1px solid #d8b8b2', cursor: 'pointer',
                backgroundColor: tab === t.id ? '#a67c76' : '#ffffff',
                color: tab === t.id ? '#ffffff' : '#4a3330',
                fontSize: 13, fontWeight: 800,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Users */}
        {tab === 'users' && (
          <section style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>إدارة المستخدمين</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: '#f7f0ef', padding: '6px 12px', borderRadius: 999, border: '1px solid #e0c5c0' }}>
                <Search size={14} color="#a67c76" />
                <input
                  placeholder="بحث بالاسم أو الجوال..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#4a3330' }}
                />
              </div>
            </div>
            {loadingUsers ? (
              <p style={{ fontSize: 13, color: '#a67c76' }}>جارٍ التحميل...</p>
            ) : filteredUsers.length === 0 ? (
              <p style={{ fontSize: 13, color: '#a67c76' }}>لا يوجد مستخدمون مسجلون. أنشئي حساباً من الصفحة الرئيسية ليظهر هنا.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e0c5c0', textAlign: 'right', color: '#a67c76' }}>
                      <th style={{ padding: '10px 8px' }}>الاسم</th>
                      <th style={{ padding: '10px 8px' }}>الجوال</th>
                      <th style={{ padding: '10px 8px' }}>البريد الإلكتروني</th>
                      <th style={{ padding: '10px 8px' }}>تاريخ التسجيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map(u => (
                      <tr key={u.id} style={{ borderBottom: '1px solid #f7f0ef' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>{u.name}</td>
                        <td style={{ padding: '10px 8px' }}>{u.phone}</td>
                        <td style={{ padding: '10px 8px' }}>{u.email}</td>
                        <td style={{ padding: '10px 8px' }}>{new Date(u.createdAt).toLocaleDateString('ar-SA')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Reservations */}
        {tab === 'reservations' && (
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 900 }}>إدارة الحجوزات</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e0c5c0', textAlign: 'right', color: '#a67c76' }}>
                    <th style={{ padding: '10px 8px' }}>العميلة</th>
                    <th style={{ padding: '10px 8px' }}>الخدمة</th>
                    <th style={{ padding: '10px 8px' }}>المتخصصة</th>
                    <th style={{ padding: '10px 8px' }}>الموعد</th>
                    <th style={{ padding: '10px 8px' }}>الدفع</th>
                    <th style={{ padding: '10px 8px' }}>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map(r => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f7f0ef' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>{r.customer}</td>
                      <td style={{ padding: '10px 8px' }}>{r.service} ({r.amount} ر.س)</td>
                      <td style={{ padding: '10px 8px' }}>{r.specialist}</td>
                      <td style={{ padding: '10px 8px' }}>{r.date} • {r.time}</td>
                      <td style={{ padding: '10px 8px' }}>{r.payment}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <select
                          value={r.status}
                          onChange={e => setReservations(prev => prev.map(item => item.id === r.id ? { ...item, status: e.target.value as ReservationRow['status'] } : item))}
                          style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid #d8b8b2', backgroundColor: '#f7f0ef', fontSize: 12, fontWeight: 700 }}
                        >
                          <option value="confirmed">مؤكد</option>
                          <option value="completed">مكتمل</option>
                          <option value="cancelled">ملغي</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 3: Specialists */}
        {tab === 'specialists' && (
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 900 }}>المتخصصات وجداول الدوام</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
              {specialists.map(sp => (
                <div key={sp.id} style={{ padding: 14, borderRadius: 14, border: '1px solid #e0c5c0', backgroundColor: '#f7f0ef' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>{sp.name}</strong>
                    <button
                      onClick={() => setSpecialists(prev => prev.map(x => x.id === sp.id ? { ...x, active: !x.active } : x))}
                      style={{
                        padding: '4px 10px', borderRadius: 999, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 800,
                        backgroundColor: sp.active ? '#a67c76' : '#d8b8b2', color: '#fff',
                      }}
                    >
                      {sp.active ? 'نشطة' : 'متوقفة'}
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#a67c76', marginTop: 4 }}>التخصص: {sp.specialty}</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>الأيام: {sp.days}</div>
                  <div style={{ fontSize: 12, marginTop: 2 }}>الساعات: {sp.hours}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Services */}
        {tab === 'services' && (
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 900 }}>إدارة الخدمات</h2>
            <form onSubmit={handleAddService} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              <input placeholder="اسم الخدمة" value={newSvcName} onChange={e => setNewSvcName(e.target.value)} style={{ flex: 2, minWidth: 160, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <select value={newSvcCat} onChange={e => setNewSvcCat(e.target.value)} style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }}>
                <option value="شعر">شعر</option>
                <option value="أظافر">أظافر</option>
                <option value="مكياج">مكياج</option>
                <option value="بشرة">بشرة</option>
              </select>
              <input type="number" placeholder="السعر (ر.س)" value={newSvcPrice} onChange={e => setNewSvcPrice(e.target.value)} style={{ width: 110, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 16px', borderRadius: 999, border: 'none', backgroundColor: '#a67c76', color: '#fff', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                <Plus size={14} /> إضافة خدمة
              </button>
            </form>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {services.map(s => (
                <div key={s.id} style={{ padding: 12, borderRadius: 12, border: '1px solid #e0c5c0', backgroundColor: '#f7f0ef' }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: '#a67c76', marginTop: 4 }}>{s.category} • {s.duration} دقيقة</div>
                  <div style={{ fontWeight: 900, marginTop: 6 }}>{s.price} ر.س</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 5: Stock & Payment Bill */}
        {tab === 'stock' && (
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 900 }}>المخزون وفاتورة الدفع</h2>
            <form onSubmit={handleStockBill} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: '#f7f0ef', border: '1px solid #e0c5c0' }}>
              <select value={billItemId} onChange={e => setBillItemId(e.target.value)} style={{ flex: 2, minWidth: 200, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }}>
                {stock.map(s => (
                  <option key={s.id} value={s.id}>{s.name} (المتوفر: {s.quantity} {s.unit})</option>
                ))}
              </select>
              <input type="number" min="1" value={billQty} onChange={e => setBillQty(e.target.value)} style={{ width: 90, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 999, border: 'none', backgroundColor: '#a67c76', color: '#ffffff', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                <Receipt size={15} /> تأكيد الفاتورة وخصم المخزون
              </button>
            </form>
            {billMsg && <p style={{ fontSize: 13, fontWeight: 700, color: '#a67c76', marginBottom: 12 }}>{billMsg}</p>}

            <form onSubmit={handleAddStock} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              <input placeholder="منتج جديد" value={newStockName} onChange={e => setNewStockName(e.target.value)} style={{ flex: 2, minWidth: 160, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <input type="number" placeholder="الكمية" value={newStockQty} onChange={e => setNewStockQty(e.target.value)} style={{ width: 90, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <input type="number" placeholder="السعر" value={newStockPrice} onChange={e => setNewStockPrice(e.target.value)} style={{ width: 90, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8b8b2', fontSize: 13 }} />
              <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 16px', borderRadius: 999, border: '1px solid #d8b8b2', backgroundColor: '#fff', color: '#4a3330', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                <Scissors size={14} /> إضافة للمخزون
              </button>
            </form>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e0c5c0', textAlign: 'right', color: '#a67c76' }}>
                  <th style={{ padding: '10px 8px' }}>المنتج</th>
                  <th style={{ padding: '10px 8px' }}>الكمية المتوفرة</th>
                  <th style={{ padding: '10px 8px' }}>السعر</th>
                </tr>
              </thead>
              <tbody>
                {stock.map(s => (
                  <tr key={s.id} style={{ borderBottom: '1px solid #f7f0ef' }}>
                    <td style={{ padding: '10px 8px', fontWeight: 700 }}>{s.name}</td>
                    <td style={{ padding: '10px 8px' }}>{s.quantity} {s.unit}</td>
                    <td style={{ padding: '10px 8px' }}>{s.price} ر.س</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  )
}
