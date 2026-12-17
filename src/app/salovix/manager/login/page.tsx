'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function SalovixManagerLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    const supabase = createClient()

    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setError('تعذّر إنهاء الجلسة السابقة. حاولي مرة أخرى.')
        return
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) {
        setError('البريد الإلكتروني أو كلمة المرور غير صحيحة.')
        return
      }

      const roleResponse = await fetch('/api/auth/role', { cache: 'no-store' })
      const role = roleResponse.ok ? await roleResponse.json() : null
      if (role?.role !== 'salovix_manager') {
        await supabase.auth.signOut()
        setError(roleResponse.ok
          ? 'هذا الحساب غير مضاف كمدير لـ SALOVIX. تواصلي مع مالكة الصالون.'
          : 'تعذّر التحقق من صلاحية الحساب. حاولي مرة أخرى.')
        return
      }

      router.push('/auth/callback?audience=salovix_manager')
    } catch {
      await supabase.auth.signOut()
      setError('تعذّر الاتصال بالخادم. حاولي مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main dir="rtl" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: '#f8f5f2', fontFamily: 'system-ui, sans-serif' }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 400, display: 'grid', gap: 16, padding: 28, border: '1px solid #eadfd8', borderRadius: 16, background: '#fff', boxShadow: '0 12px 40px rgba(40,20,10,.08)' }}>
        <div>
          <p style={{ margin: 0, color: '#a66f65', fontSize: 12, fontWeight: 800, letterSpacing: '.12em' }}>SALOVIX MANAGEMENT</p>
          <h1 style={{ margin: '8px 0 4px', fontSize: 24, color: '#241a17' }}>دخول الإدارة</h1>
          <p style={{ margin: 0, color: '#75645e', fontSize: 14 }}>استخدمي حساب مدير SALOVIX.</p>
        </div>
        <label style={{ display: 'grid', gap: 6, color: '#473832', fontSize: 13, fontWeight: 700 }}>
          البريد الإلكتروني
          <input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} dir="ltr" style={{ width: '100%', boxSizing: 'border-box', padding: 12, border: '1px solid #d9cbc3', borderRadius: 8 }} />
        </label>
        <label style={{ display: 'grid', gap: 6, color: '#473832', fontSize: 13, fontWeight: 700 }}>
          كلمة المرور
          <input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} dir="ltr" style={{ width: '100%', boxSizing: 'border-box', padding: 12, border: '1px solid #d9cbc3', borderRadius: 8 }} />
        </label>
        {error && <p role="alert" style={{ margin: 0, color: '#b42318', fontSize: 13 }}>{error}</p>}
        <button type="submit" disabled={loading} style={{ padding: 13, border: 0, borderRadius: 8, background: loading ? '#ad938e' : '#985f56', color: '#fff', fontWeight: 800, cursor: loading ? 'wait' : 'pointer' }}>
          {loading ? 'جارٍ التحقق...' : 'دخول لوحة SALOVIX'}
        </button>
      </form>
    </main>
  )
}
