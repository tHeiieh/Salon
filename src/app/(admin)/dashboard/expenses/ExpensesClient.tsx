'use client'

import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '@/components/dashboard/Modal'
import { formatCurrency } from '@/lib/utils'
import { saveExpense } from './actions'
import { EXPENSE_TYPES, getExpenseAmounts, type Expense } from './expense'
import styles from '../operations.module.css'

const EMPTY_FORM = { type: '', amount: '', taxable: false, dueDate: '', notes: '' }
const monthKey = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Riyadh', year: 'numeric', month: 'numeric' })

export function ExpensesClient({ expenses: initial, loadFailed }: { expenses: Expense[]; loadFailed: boolean }) {
  const [expenses, setExpenses] = useState(initial)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formId, setFormId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const amounts = getExpenseAmounts(Number(form.amount) || 0, form.taxable)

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
      setNotice('تم حفظ المصروف.')
    } catch {
      setError('تعذّر الاتصال لحفظ المصروف. حاول مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  const currentMonth = monthKey.format(new Date())
  const total = expenses.reduce((sum, expense) => sum + Number(expense.total_amount), 0)
  const monthTotal = expenses.reduce((sum, expense) =>
    expense.created_at && monthKey.format(new Date(expense.created_at)) === currentMonth
      ? sum + Number(expense.total_amount) : sum, 0)

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div><p className={styles.eyebrow}>EXPENSES</p><h1>المصروفات</h1></div>
        <button type="button" className={styles.primary} onClick={openForm} disabled={loadFailed}><Plus size={15} aria-hidden="true" />مصروف جديد</button>
      </header>

      {loadFailed ? <p role="alert" className={styles.error}>تعذّر تحميل المصروفات. حدّث الصفحة للمحاولة مرة أخرى.</p> : (
        <>
          <dl className={styles.stats}>
            <div><dt>إجمالي المصروفات</dt><dd>{formatCurrency(total)}</dd></div>
            <div><dt>عدد السجلات</dt><dd>{expenses.length}</dd></div>
            <div><dt>هذا الشهر</dt><dd>{formatCurrency(monthTotal)}</dd></div>
          </dl>
          {notice && <p role="status" className={styles.success}>{notice}</p>}
          <div className={styles.table}>
            {expenses.length === 0 ? <p className={styles.empty}>لا توجد مصروفات مسجلة</p> : (
              <table>
                <thead><tr>{['المرجع', 'النوع', 'المبلغ الكلي', 'تاريخ الاستحقاق', 'الحالة', 'ملاحظات'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>
                  {expenses.map(expense => (
                    <tr key={expense.id}>
                      <td>{expense.reference_number || '—'}</td>
                      <td>{expense.expense_type || '—'}</td>
                      <td><strong>{formatCurrency(expense.total_amount)}</strong>
                        {Number(expense.tax_amount) > 0 && <small>يشمل ضريبة {formatCurrency(expense.tax_amount)}</small>}
                      </td>
                      <td>{expense.due_date || '—'}</td>
                      <td>{expense.payment_status === 'paid' ? 'مدفوع' : 'غير مدفوع'}</td>
                      <td>{expense.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {formId && (
        <Modal title="مصروف جديد" onClose={closeForm}>
          <form className={styles.form} onSubmit={handleSubmit} aria-busy={loading}>
            <label>نوع المصروف
              <select className={styles.field} required disabled={loading} value={form.type} onChange={event => setForm({ ...form, type: event.target.value })}>
                <option value="">اختر النوع</option>
                {EXPENSE_TYPES.map(type => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className={styles.checkbox}>
              <input type="checkbox" checked={form.taxable} disabled={loading} onChange={event => setForm({ ...form, taxable: event.target.checked })} />
              مصروف ضريبي (١٥٪)
            </label>
            <label>{form.taxable ? 'المبلغ (قبل الضريبة)' : 'المبلغ الكلي'}
              <input className={styles.field} type="number" inputMode="decimal" min="0.01" max="999999999.99" step="0.01" required disabled={loading}
                value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} />
            </label>
            {form.taxable && (
              <dl className={styles.summary} aria-live="polite">
                <div><dt>ضريبة القيمة المضافة (١٥٪)</dt><dd>{formatCurrency(amounts.tax)}</dd></div>
                <div><dt>الإجمالي شامل الضريبة</dt><dd>{formatCurrency(amounts.total)}</dd></div>
              </dl>
            )}
            <label>تاريخ الاستحقاق
              <input className={styles.field} type="date" value={form.dueDate} disabled={loading} onChange={event => setForm({ ...form, dueDate: event.target.value })} />
            </label>
            <label>ملاحظات
              <input className={styles.field} value={form.notes} maxLength={2000} disabled={loading} onChange={event => setForm({ ...form, notes: event.target.value })} />
            </label>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formButtons}>
              <button type="submit" className={styles.primary} disabled={loading}>{loading ? 'جارٍ الحفظ…' : 'حفظ'}</button>
              <button type="button" className={styles.secondary} onClick={closeForm} disabled={loading}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
