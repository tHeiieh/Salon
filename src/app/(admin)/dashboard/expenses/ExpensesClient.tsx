'use client'

import { useState, type FormEvent } from 'react'
import { CalendarDays, Filter, Plus, Search } from 'lucide-react'
import { Modal } from '@/components/dashboard/Modal'
import { formatCurrency } from '@/lib/utils'
import { saveExpense, updateExpensePayment } from './actions'
import { EXPENSE_TYPES, PAYMENT_STATUSES, RECIPIENT_TYPES, readExpenseDetails, type Expense, type ExpenseStaffMember, type PaymentStatus } from './expense'
import styles from '../operations.module.css'

const EMPTY_FORM = { type: '', item: '', amount: '', paymentStatus: 'unpaid' as PaymentStatus, dueDate: '', recipientType: '', recipientName: '', staffId: '' }
const STAFF_GROUPS = ['الأخصائيات', 'الكاشير وطاقم الإدارة', 'المديرون'] as const
const EMPTY_FILTERS = { search: '', type: '', status: '', recipient: '', from: '', to: '' }
const PAGE_SIZE = 15
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' })

export function ExpensesClient({ expenses: initial, loadFailed, staff, staffLoadFailed }: {
  expenses: Expense[]; loadFailed: boolean; staff: ExpenseStaffMember[]; staffLoadFailed: boolean
}) {
  const [expenses, setExpenses] = useState(initial)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formId, setFormId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [savingStatus, setSavingStatus] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [statusError, setStatusError] = useState('')
  const [notice, setNotice] = useState('')

  const types = [...new Set([...EXPENSE_TYPES, ...expenses.flatMap(expense => expense.expense_type ? [expense.expense_type] : [])])]
  const search = filters.search.trim().toLocaleLowerCase('ar')
  const filtered = expenses.map(expense => ({ expense, details: readExpenseDetails(expense.notes) })).filter(({ expense, details }) => {
    const status = expense.payment_status === 'paid' ? 'paid' : 'unpaid'
    const date = expense.created_at ? dateFormat.format(new Date(expense.created_at)) : ''
    return (!filters.type || expense.expense_type === filters.type)
      && (!filters.status || filters.status === status)
      && (!filters.recipient || details.recipientType === filters.recipient)
      && (!filters.from || (date && date >= filters.from))
      && (!filters.to || (date && date <= filters.to))
      && (!search || [expense.reference_number, expense.expense_type, details.item, details.recipientName]
        .some(value => value?.toLocaleLowerCase('ar').includes(search)))
  })
  const totals = filtered.reduce((total, { expense }) => {
    const amount = Number(expense.total_amount)
    total[expense.payment_status === 'paid' ? 'paid' : 'unpaid'] += amount
    return total
  }, { paid: 0, unpaid: 0 })
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages)

  function updateFilter(key: keyof typeof EMPTY_FILTERS, value: string) {
    setFilters(previous => ({ ...previous, [key]: value }))
    setPage(1)
  }

  function openForm() {
    setForm(EMPTY_FORM)
    setError('')
    setNotice('')
    setFormId(crypto.randomUUID())
  }

  function closeForm() {
    if (!loading) setFormId(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!formId || loading) return
    setLoading(true)
    setError('')
    try {
      const result = await saveExpense({ id: formId, ...form })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setExpenses(previous => [result.expense, ...previous.filter(expense => expense.id !== result.expense.id)])
      setFormId(null)
      setPage(1)
      setNotice('تم حفظ المصروف.')
    } catch {
      setError('تعذّر الاتصال لحفظ المصروف. حاول مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  async function changePaymentStatus(id: string, paymentStatus: PaymentStatus) {
    if (savingStatus) return
    setSavingStatus(id)
    setStatusError('')
    setNotice('')
    try {
      const result = await updateExpensePayment({ id, paymentStatus })
      if ('error' in result) {
        setStatusError(result.error)
        return
      }
      setExpenses(previous => previous.map(expense => expense.id === id ? result.expense : expense))
      setNotice('تم تحديث حالة الدفع.')
    } catch {
      setStatusError('تعذّر الاتصال لحفظ حالة الدفع. حاول مرة أخرى.')
    } finally {
      setSavingStatus(null)
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div><p className={styles.eyebrow}>EXPENSES</p><h1>المصروفات</h1></div>
        <button type="button" className={styles.primary} onClick={openForm} disabled={loadFailed}><Plus size={15} aria-hidden="true" />مصروف جديد</button>
      </header>

      {loadFailed ? <p role="alert" className={styles.error}>تعذّر تحميل المصروفات. حدّث الصفحة للمحاولة مرة أخرى.</p> : (
        <>
          <dl className={styles.stats}>
            <div><dt>إجمالي المصروفات</dt><dd>{formatCurrency(totals.paid + totals.unpaid)}</dd></div>
            <div><dt>تم الدفع</dt><dd>{formatCurrency(totals.paid)}</dd></div>
            <div><dt>لم يتم الدفع</dt><dd>{formatCurrency(totals.unpaid)}</dd></div>
          </dl>

          {notice && <p role="status" className={styles.success}>{notice}</p>}
          {statusError && <p role="alert" className={styles.error}>{statusError}</p>}
          <section className={styles.report} aria-labelledby="expense-report">
            <div className={styles.reportHeader}>
              <div><h2 id="expense-report">سجل المصروفات</h2><p>{filtered.length} سجل</p></div>
              <button type="button" className={styles.secondary} onClick={() => { setFilters(EMPTY_FILTERS); setPage(1) }}><Filter size={14} aria-hidden="true" />مسح الفلاتر</button>
            </div>
            <div className={styles.filters} aria-label="فلاتر سجل المصروفات" role="group">
              <label><span><Search size={14} aria-hidden="true" />بحث</span><input className={styles.field} type="search" placeholder="البند، الجهة أو المرجع" value={filters.search} onChange={event => updateFilter('search', event.target.value)} /></label>
              <label>النوع<select className={styles.field} value={filters.type} onChange={event => updateFilter('type', event.target.value)}>
                <option value="">كل الأنواع</option>{types.map(type => <option key={type}>{type}</option>)}
              </select></label>
              <label>حالة الدفع<select className={styles.field} value={filters.status} onChange={event => updateFilter('status', event.target.value)}>
                <option value="">كل الحالات</option>{Object.entries(PAYMENT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>نوع الجهة<select className={styles.field} value={filters.recipient} onChange={event => updateFilter('recipient', event.target.value)}>
                <option value="">كل الجهات</option>{RECIPIENT_TYPES.map(type => <option key={type}>{type}</option>)}
              </select></label>
              <label><span><CalendarDays size={14} aria-hidden="true" />تاريخ التسجيل من</span><input className={styles.field} type="date" max={filters.to || undefined} value={filters.from} onChange={event => updateFilter('from', event.target.value)} /></label>
              <label>إلى<input className={styles.field} type="date" min={filters.from || undefined} value={filters.to} onChange={event => updateFilter('to', event.target.value)} /></label>
            </div>
            <div className={styles.reportTable}>
              {filtered.length === 0 ? <p className={styles.empty}>{expenses.length ? 'لا توجد مصروفات مطابقة للفلاتر.' : 'لا توجد مصروفات مسجلة.'}</p> : (
                <table>
                  <thead><tr>{['المرجع', 'النوع', 'البند', 'الجهة', 'المبلغ الكلي', 'تاريخ الاستحقاق', 'حالة الدفع'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                  <tbody>
                    {filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map(({ expense, details }) => {
                      const status: PaymentStatus = expense.payment_status === 'paid' ? 'paid' : 'unpaid'
                      return (
                        <tr key={expense.id}>
                          <td><bdi className={styles.reference}>{expense.reference_number || '—'}</bdi></td>
                          <td>{expense.expense_type || '—'}</td>
                          <td className={styles.itemColumn}>{details.item || '—'}</td>
                          <td>{details.recipientName || '—'}{details.recipientType && <small>{details.recipientType}</small>}</td>
                          <td><strong className={styles.amount}>{formatCurrency(expense.total_amount)}</strong></td>
                          <td><bdi>{expense.due_date || '—'}</bdi></td>
                          <td><select className={styles.paymentBadge} data-status={status} value={status} disabled={savingStatus !== null}
                            aria-label={`حالة دفع ${expense.reference_number || expense.id}`}
                            onChange={event => void changePaymentStatus(expense.id, event.target.value as PaymentStatus)}>
                            {Object.entries(PAYMENT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
            {pages > 1 && <nav className={styles.pagination} aria-label="صفحات المصروفات">
              <button className={styles.secondary} type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>السابق</button>
              <span>صفحة {currentPage} من {pages}</span>
              <button className={styles.secondary} type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>التالي</button>
            </nav>}
          </section>
        </>
      )}

      {formId && (
        <Modal title="مصروف جديد" onClose={closeForm}>
          <form className={styles.form} onSubmit={handleSubmit} aria-busy={loading}>
            <label>نوع المصروف<select className={styles.field} required disabled={loading} value={form.type} onChange={event => setForm({ ...form, type: event.target.value })}>
              <option value="">اختر النوع</option>{EXPENSE_TYPES.map(type => <option key={type}>{type}</option>)}
            </select></label>
            <label>البند<input className={styles.field} value={form.item} maxLength={2000} disabled={loading} onChange={event => setForm({ ...form, item: event.target.value })} /></label>
            <label>نوع الجهة<select className={styles.field} required={form.type === 'سلفة'} disabled={loading} value={form.recipientType}
              onChange={event => setForm({ ...form, recipientType: event.target.value, recipientName: '', staffId: '' })}>
              <option value="">{form.type === 'سلفة' ? 'اختر الجهة' : 'بدون جهة'}</option>{RECIPIENT_TYPES.map(type => <option key={type}>{type}</option>)}
            </select></label>
            {form.recipientType === 'موظف' && (
              <label>اسم الموظف
                <select className={styles.field} value={form.staffId} required disabled={loading || !staff.length}
                  onChange={event => setForm({ ...form, staffId: event.target.value })}>
                  <option value="">اختر الموظف</option>
                  {STAFF_GROUPS.map(group => {
                    const members = staff.filter(person => person.group === group)
                    return members.length > 0 && <optgroup key={group} label={group}>
                      {members.map(person => <option key={person.id} value={person.id}>
                        {person.name}{person.active ? '' : ' (غير نشط)'}
                      </option>)}
                    </optgroup>
                  })}
                </select>
                {staffLoadFailed && <span role="alert" className={styles.error}>تعذّر تحميل قائمة الموظفين. حدّث الصفحة للمحاولة مرة أخرى.</span>}
                {!staffLoadFailed && !staff.length && <span className={styles.muted}>لا توجد أسماء موظفين مسجّلة لهذا الصالون.</span>}
              </label>
            )}
            {form.recipientType === 'مورد' && <label>اسم الجهة<input className={styles.field} value={form.recipientName} required maxLength={160} disabled={loading}
              onChange={event => setForm({ ...form, recipientName: event.target.value })} /></label>}
            <label>المبلغ الكلي<input className={styles.field} type="number" inputMode="decimal" min="0.01" max="999999999.99" step="0.01" required disabled={loading}
              value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} /></label>
            <div className={styles.formPair}>
              <label>تاريخ الاستحقاق<input className={styles.field} type="date" value={form.dueDate} disabled={loading} onChange={event => setForm({ ...form, dueDate: event.target.value })} /></label>
              <label>الحالة<select className={styles.field} disabled={loading} value={form.paymentStatus} onChange={event => setForm({ ...form, paymentStatus: event.target.value as PaymentStatus })}>
                {Object.entries(PAYMENT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
            </div>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formButtons}>
              <button type="submit" className={styles.primary} disabled={loading || (form.recipientType === 'موظف' && !staff.length)}>{loading ? 'جارٍ الحفظ…' : 'حفظ'}</button>
              <button type="button" className={styles.secondary} onClick={closeForm} disabled={loading}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
