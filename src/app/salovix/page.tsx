'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, User, LogIn, UserPlus, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { User as AuthUser } from '@supabase/supabase-js'

interface SalovixUser {
  id: string
  name: string
  phone: string
  email: string
  createdAt: string
}

function getSignupErrorMessage(code: string | undefined, message: string, status?: number) {
  const normalized = `${code ?? ''} ${message}`.toLowerCase()
  if (/already registered|already exists|user_already_exists/.test(normalized)) {
    return 'هذا البريد مسجل مسبقًا. سجّلي الدخول أو استخدمي بريدًا آخر.'
  }
  if (/weak_password|password.*(short|length|at least)|at least \d+ characters/.test(normalized)) {
    return 'كلمة المرور قصيرة جدًا. اختاري كلمة مرور أقوى.'
  }
  if (/invalid.*email|email_address_invalid/.test(normalized)) {
    return 'تحققي من صيغة البريد الإلكتروني.'
  }
  if (/signup_disabled|signups not allowed/.test(normalized)) {
    return 'إنشاء الحسابات متوقف حاليًا. تواصلي مع إدارة الصالون.'
  }
  if (/rate.?limit|too many requests|over_email_send_rate_limit/.test(normalized) || status === 429) {
    return 'تم تجاوز عدد محاولات التسجيل أو رسائل التحقق. انتظري قليلًا ثم حاولي مرة أخرى.'
  }
  if (/email_provider_disabled|smtp|mail service/.test(normalized)) {
    return 'إعداد إرسال البريد في Supabase غير مكتمل. تحققي من إعدادات Authentication والبريد.'
  }
  if (/database error|unexpected_failure|500|trigger|user_profiles/.test(normalized)) {
    return 'تعذّر حفظ الحساب في قاعدة البيانات. تحققي من سجل Auth ومن trigger إنشاء user_profiles في Supabase.'
  }
  const diagnostic = code || (status ? `HTTP ${status}` : 'غير متاح')
  return `تعذّر إنشاء الحساب. رمز الخطأ: ${diagnostic}. تحققي من إعدادات Authentication في Supabase.`
}

function toSalovixUser(user: AuthUser): SalovixUser {
  return {
    id: user.id,
    name: user.user_metadata.name || user.user_metadata.name_ar || user.email || '',
    phone: user.user_metadata.phone || '',
    email: user.email || '',
    createdAt: user.created_at,
  }
}

const COLLECTIONS = [
  { year: '2022', title: 'Hair Styling', cat: 'hair', img: '/media/salovix/hair.jpg' },
  { year: '2023', title: 'Nail Art', cat: 'nails', img: '/media/salovix/nails.jpg' },
  { year: '2024', title: 'Makeup Glow', cat: 'makeup', img: '/media/salovix/makeup.jpg' },
  { year: '2025', title: 'Skincare Spa', cat: 'skincare', img: '/media/salovix/skincare.jpg' },
]

export default function SalovixPage() {
  const router = useRouter()
  const [newsletterEmail, setNewsletterEmail] = useState('')
  const [currentUser, setCurrentUser] = useState<SalovixUser | null>(null)
  const [authModal, setAuthModal] = useState<'signin' | 'signup' | null>(null)
  const [authName, setAuthName] = useState('')
  const [authPhone, setAuthPhone] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    const showCustomerSession = async (user: AuthUser | null) => {
      if (!user) {
        setCurrentUser(null)
        return
      }
      const response = await fetch('/api/auth/role', { cache: 'no-store' })
      if (!response.ok) {
        setCurrentUser(null)
        return
      }
      const { role } = await response.json()
      setCurrentUser(role === 'salovix_customer' || role === 'customer' ? toSalovixUser(user) : null)
    }

    supabase.auth.getUser().then(({ data }) => showCustomerSession(data.user))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void showCustomerSession(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault()
    setAuthError(null)
    setAuthLoading(true)
    try {
      const supabase = createClient()
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setAuthError('تعذّر إنهاء الجلسة السابقة. حاولي مرة أخرى.')
        return
      }
      const result = authModal === 'signin'
        ? await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
        : await supabase.auth.signUp({
            email: authEmail,
            password: authPassword,
            options: { data: { name: authName.trim(), phone: authPhone.trim(), account_scope: 'salovix' } },
          })
      if (result.error) {
        if (authModal === 'signup') {
          console.error('Customer signup failed', {
            code: result.error.code,
            status: result.error.status,
          })
        }
        setAuthError(authModal === 'signin'
          ? 'بيانات الدخول غير صحيحة'
          : getSignupErrorMessage(result.error.code, result.error.message, result.error.status))
        return
      }

      let session = result.data.session
      if (authModal === 'signup' && !session) {
        const signInResult = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: authPassword,
        })
        if (signInResult.error) {
          setAuthError(signInResult.error.code === 'email_not_confirmed'
            ? 'تم إنشاء الحساب. عطّلي تأكيد البريد في إعدادات Supabase لتسجيل الدخول مباشرة، أو أكّدي البريد أولًا.'
            : 'تم إنشاء الحساب، لكن تعذّر تسجيل الدخول مباشرة. حاولي تسجيل الدخول بالحساب الآن.')
          return
        }
        session = signInResult.data.session
      }

      if (!session) {
        setAuthError('تم إنشاء الحساب. سجّلي الدخول مرة أخرى للمتابعة.')
        return
      }
      const roleResponse = await fetch('/api/auth/role', { cache: 'no-store' })
      const roleResult = roleResponse.ok ? await roleResponse.json() : null
      if (roleResult?.role !== 'salovix_customer' && roleResult?.role !== 'customer') {
        await supabase.auth.signOut()
        setAuthError(roleResponse.ok
          ? 'هذا الحساب غير مسجل كعميلة في SALOVIX.'
          : 'تعذّر التحقق من صلاحية الحساب. حاولي مرة أخرى.')
        return
      }
      router.push('/auth/callback?audience=salovix_customer&next=%2Fsalovix')
      return
    } catch {
      await createClient().auth.signOut()
      setAuthError('تعذّر الاتصال بالخادم')
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleLogout() {
    await createClient().auth.signOut()
    setCurrentUser(null)
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#ffffff', color: '#18181b', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* 1. HERO SECTION WITH BACKGROUND IMAGE */}
      <section style={{
        backgroundImage: 'linear-gradient(160deg, rgba(236,208,208,0.72) 0%, rgba(217,174,177,0.75) 55%, rgba(184,135,139,0.85) 100%), url(/media/salovix/hero.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: '#ffffff',
        padding: '28px 32px 48px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Top Bar */}
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20 }}>
          <div style={{ display: 'flex', gap: 36, alignItems: 'flex-start' }}>
            <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: '-0.04em' }}>SALOVIX</div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', borderLeft: '1px solid rgba(255,255,255,0.4)', paddingLeft: 14 }}>
              <Link href="/salovix" style={{ color: '#fff', textDecoration: 'none' }}>HOME</Link>
              <a href="#collections" style={{ color: '#fff', textDecoration: 'none' }}>2025 COLLECTION</a>
              <Link href="/salovix/book" style={{ color: '#fff', textDecoration: 'none' }}>BOOK NOW</Link>
            </nav>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em' }}>
              {currentUser ? (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.2)', padding: '6px 12px', borderRadius: 20 }}>
                    <User size={13} /> {currentUser.name}
                  </span>
                  <Link href="/account" style={{ color: '#fff', textDecoration: 'none' }}>حجوزاتي</Link>
                  <button onClick={handleLogout} style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.6)', color: '#fff', borderRadius: 20, padding: '5px 12px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                    <LogOut size={12} />
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => { setAuthModal('signin'); setAuthError(null) }} style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.7)', color: '#fff', borderRadius: 20, padding: '6px 14px', cursor: 'pointer', fontSize: 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <LogIn size={12} /> SIGN IN
                  </button>
                  <button onClick={() => { setAuthModal('signup'); setAuthError(null) }} style={{ background: '#fff', border: 'none', color: '#b8878b', borderRadius: 20, padding: '6px 14px', cursor: 'pointer', fontSize: 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <UserPlus size={12} /> ACCOUNT
                  </button>
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#fff', borderRadius: 999, padding: '4px 6px 4px 16px', width: 260 }}>
              <input
                type="email"
                placeholder="YOUR EMAIL"
                value={newsletterEmail}
                onChange={e => setNewsletterEmail(e.target.value)}
                style={{ border: 'none', outline: 'none', fontSize: 11, fontWeight: 700, color: '#18181b', flex: 1, background: 'transparent' }}
              />
              <Link
                href="/salovix/book"
                style={{ width: 30, height: 30, borderRadius: '50%', backgroundColor: '#d9aeb1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
              >
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>

        {/* Hero Centerpiece */}
        <div style={{ maxWidth: 1200, margin: '48px auto 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 }}>
          <div style={{ maxWidth: 360 }}>
            <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.02em', marginBottom: 8 }}>FASHIONABLE</div>
            <p style={{ fontSize: 13, lineHeight: 1.5, opacity: 0.95, margin: 0 }}>
              For us there are no rules, we just want you to look amazing. Book your beauty session with Salovix.
            </p>
          </div>

          <Link
            href="/salovix/book"
            style={{
              width: 140, height: 140, borderRadius: 18,
              background: 'rgba(255,255,255,0.22)', backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255,255,255,0.45)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: '#fff', textDecoration: 'none', fontWeight: 800, fontSize: 13, letterSpacing: '0.08em',
            }}
          >
            <div style={{ width: 64, height: 64, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
              EXPLORE
            </div>
            <span style={{ fontSize: 10, opacity: 0.9 }}>BOOK NOW</span>
          </Link>
        </div>

        {/* Giant Display Wordmark */}
        <div style={{ maxWidth: 1200, margin: '12px auto 0', fontSize: 'clamp(48px, 11vw, 130px)', fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 0.9, textAlign: 'center', userSelect: 'none' }}>
          EVERYDAY
        </div>
      </section>

      {/* 2. EDITORIAL STATEMENT + 4 COLLECTION CARDS WITH IMAGES */}
      <section id="collections" style={{ maxWidth: 1200, margin: '0 auto', padding: '56px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 64, fontWeight: 900, color: '#f2c6c6', lineHeight: 0.85 }}>BE</div>
          <div style={{ fontSize: 12, color: '#52525b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 48, height: 1, backgroundColor: '#18181b', display: 'inline-block' }} />
            It&apos;s never too late to look good
          </div>
        </div>

        <h2 style={{ fontSize: 'clamp(22px, 3vw, 34px)', fontWeight: 900, lineHeight: 1.2, margin: '0 0 36px', maxWidth: 900 }}>
          A PART OF THE BEAUTY REVOLUTION AND EMBRACE A PERSONALIZED{' '}
          <span style={{ color: '#f2c6c6' }}>STYLING EXPERIENCE</span> LIKE NO OTHER.
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18 }}>
          {COLLECTIONS.map(col => (
            <Link
              key={col.year}
              href={`/salovix/book?cat=${col.cat}`}
              style={{
                height: 260, borderRadius: 20, textDecoration: 'none',
                backgroundImage: `linear-gradient(to top, rgba(24,24,27,0.65) 0%, rgba(24,24,27,0.05) 55%), url(${col.img})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                position: 'relative', overflow: 'hidden', display: 'block',
              }}
            >
              <div style={{
                position: 'absolute', top: 0, left: 0, backgroundColor: '#fff',
                padding: '8px 16px 10px', borderBottomRightRadius: 16,
                fontSize: 12, fontWeight: 800, color: '#18181b',
              }}>
                <div>Collection</div>
                <div style={{ color: '#b8878b' }}>{col.year}</div>
              </div>
              <div style={{ position: 'absolute', bottom: 16, left: 16, fontSize: 18, fontWeight: 900, color: '#ffffff' }}>
                {col.title}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. DARK BENTO CTA SECTION */}
      <section style={{ backgroundColor: '#09090b', color: '#ffffff', padding: '48px 24px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#f2c6c6', marginBottom: 6 }}>BEST SELLERS &amp; RESERVATIONS</div>
            <p style={{ margin: 0, fontSize: 13, color: '#a1a1aa' }}>
              Reserve your session with our specialized stylists — Apple Pay &amp; Mada Card supported.
            </p>
          </div>
          <Link
            href="/salovix/book"
            style={{
              padding: '14px 32px', borderRadius: 999, backgroundColor: '#f2c6c6',
              color: '#18181b', fontSize: 14, fontWeight: 900, textDecoration: 'none',
            }}
          >
            BOOK APPOINTMENT →
          </Link>
        </div>
      </section>

      {/* Auth Modal */}
      {authModal && (
        <div dir="rtl" style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(9, 9, 11, 0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
        }}>
          <div style={{ backgroundColor: '#fff', borderRadius: 20, padding: 24, width: '100%', maxWidth: 400, color: '#18181b' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 18, fontWeight: 900 }}>
              {authModal === 'signup' ? 'إنشاء حساب جديد في Salovix' : 'تسجيل الدخول إلى Salovix'}
            </h3>
            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {authModal === 'signup' && (
                <>
                  <input required placeholder="الاسم الكامل" value={authName} onChange={e => setAuthName(e.target.value)} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e4e4e7', fontSize: 13 }} />
                  <input required placeholder="رقم الجوال" value={authPhone} onChange={e => setAuthPhone(e.target.value)} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e4e4e7', fontSize: 13 }} />
                </>
              )}
              <input required type="email" placeholder="البريد الإلكتروني" value={authEmail} onChange={e => setAuthEmail(e.target.value)} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e4e4e7', fontSize: 13 }} />
              <input required type="password" placeholder="كلمة المرور" value={authPassword} onChange={e => setAuthPassword(e.target.value)} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e4e4e7', fontSize: 13 }} />
              {authError && <div style={{ color: '#dc2626', fontSize: 12, fontWeight: 700 }}>{authError}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button type="submit" disabled={authLoading} style={{ flex: 1, padding: '10px 14px', borderRadius: 999, border: 'none', backgroundColor: '#18181b', color: '#f2c6c6', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                  {authLoading ? 'جارٍ الحفظ...' : authModal === 'signup' ? 'إنشاء الحساب' : 'دخول'}
                </button>
                <button type="button" onClick={() => setAuthModal(null)} style={{ padding: '10px 14px', borderRadius: 999, border: '1px solid #e4e4e7', backgroundColor: '#fff', color: '#18181b', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
