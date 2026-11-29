'use client'

import { useState, type FormEvent } from 'react'
import { AlertTriangle, ClipboardCheck, Plus } from 'lucide-react'
import { Modal } from '@/components/dashboard/Modal'
import { formatCurrency } from '@/lib/utils'
import { saveStockCount, saveStockItem } from './actions'
import type { StockItem } from './stock'
import styles from '../operations.module.css'

const EMPTY_FORM = { name: '', category: '', quantity: '', unit: 'قطعة', value: '', alertThreshold: '' }
const FORM_FIELDS = [
  { key: 'name', label: 'اسم المنتج', required: true, maxLength: 160 },
  { key: 'category', label: 'الفئة', maxLength: 120 },
  { key: 'quantity', label: 'الكمية', numeric: true },
  { key: 'unit', label: 'الوحدة', required: true, maxLength: 30 },
  { key: 'value', label: 'سعر الوحدة (ر.س)', numeric: true },
  { key: 'alertThreshold', label: 'حد تنبيه انخفاض المخزون', numeric: true },
] as const
const formatQuantity = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 6 })

type RowStatus = { kind: 'saving' | 'success' | 'error'; message: string }

function quantityOf(item: StockItem) {
  return Number(item.quantity ?? 0)
}

function isLow(item: StockItem) {
  return item.alert_threshold !== null && quantityOf(item) > 0 && quantityOf(item) <= Number(item.alert_threshold)
}

export function StockClient({ items: initial, loadFailed }: { items: StockItem[]; loadFailed: boolean }) {
  const [items, setItems] = useState(initial)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formId, setFormId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [countMode, setCountMode] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [rowStatus, setRowStatus] = useState<Record<string, RowStatus | undefined>>({})
  const [search, setSearch] = useState('')

  const totalValue = items.reduce((sum, item) => sum + Number(item.value) * quantityOf(item), 0)
  const lowStock = items.filter(isLow).length
  const outOfStock = items.filter(item => quantityOf(item) === 0).length
  const searchText = search.trim().toLocaleLowerCase('ar')
  const countedItems = items.filter(item => item.name.toLocaleLowerCase('ar').includes(searchText)
    || item.category?.toLocaleLowerCase('ar').includes(searchText))

  function openForm() {
    setForm(EMPTY_FORM)
    setError('')
    setNotice('')
    setFormId(crypto.randomUUID())
  }

  function closeForm() {
    if (!loading) setFormId(null)
  }

  function replaceItem(item: StockItem) {
    setItems(previous => previous.map(row => row.id === item.id ? item : row))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!formId || loading) return
    setLoading(true)
    setError('')
    try {
      const result = await saveStockItem({
        id: formId, name: form.name, category: form.category, unit: form.unit,
        quantity: Number(form.quantity), value: Number(form.value),
        alertThreshold: form.alertThreshold === '' ? null : Number(form.alertThreshold),
      })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setItems(previous => [...previous.filter(item => item.id !== result.item.id), result.item]
        .sort((a, b) => a.name.localeCompare(b.name, 'ar')))
      setFormId(null)
      setNotice('تم حفظ المنتج.')
    } catch {
      setError('تعذّر الاتصال لحفظ المنتج. حاول مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  async function changeQuantity(item: StockItem, counted: number, stocktake = false) {
    if (rowStatus[item.id]?.kind === 'saving') return
    setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'saving', message: 'جارٍ الحفظ…' } }))
    try {
      const result = await saveStockCount({ id: item.id, expected: item.quantity === null ? null : quantityOf(item), counted })
      if ('error' in result) {
        if (result.current) replaceItem(result.current)
        setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'error', message: result.error } }))
        return
      }
      replaceItem(result.item)
      if (stocktake) setDrafts(previous => ({ ...previous, [item.id]: '' }))
      setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'success', message: 'تم حفظ الكمية.' } }))
    } catch {
      setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'error', message: 'تعذّر الاتصال لحفظ الكمية. حاول مرة أخرى.' } }))
    }
  }

  function statusMessage(id: string) {
    const status = rowStatus[id]
    if (!status) return null
    return <small role={status.kind === 'error' ? 'alert' : 'status'} className={status.kind === 'error' ? styles.error : styles.muted}>{status.message}</small>
  }

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div><p className={styles.eyebrow}>STOCK</p><h1>المخزون</h1></div>
        <div className={styles.controls}>
          <button type="button" className={styles.secondary} onClick={() => setCountMode(!countMode)} disabled={loadFailed}>
            <ClipboardCheck size={16} aria-hidden="true" />{countMode ? 'العودة للمخزون' : 'جرد المخزون'}
          </button>
          <button type="button" className={styles.primary} onClick={openForm} disabled={loadFailed}><Plus size={15} aria-hidden="true" />منتج جديد</button>
        </div>
      </header>

      {loadFailed ? <p role="alert" className={styles.error}>تعذّر تحميل المخزون. حدّث الصفحة للمحاولة مرة أخرى.</p> : (
        <>
          <dl className={styles.stats}>
            <div><dt>قيمة المخزون</dt><dd>{formatCurrency(totalValue)}</dd></div>
            <div><dt>ينفد قريبًا</dt><dd>{lowStock}</dd></div>
            <div><dt>نفد من المخزون</dt><dd>{outOfStock}</dd></div>
            <div><dt>إجمالي الأصناف</dt><dd>{items.length}</dd></div>
          </dl>
          {notice && <p role="status" className={styles.success}>{notice}</p>}
          {countMode ? (
            <section className={styles.page} aria-labelledby="stocktake-title">
              <header className={styles.heading}>
                <div>
                  <h2 id="stocktake-title" style={{ margin: '0 0 5px', fontWeight: 800 }}>جرد المخزون</h2>
                  <p className={styles.countIntro}>أدخل الكمية الفعلية لكل صنف، ثم اضغط حفظ بجواره.</p>
                </div>
                {items.length > 0 && <input type="search" aria-label="ابحث عن صنف" placeholder="ابحث عن صنف" className={styles.field} style={{ maxWidth: 240 }} value={search} onChange={event => setSearch(event.target.value)} />}
              </header>
              <div className={styles.table}>
                {countedItems.length === 0 ? <p className={styles.empty}>{items.length ? 'لا توجد أصناف مطابقة للبحث.' : 'أضف منتجًا لبدء الجرد.'}</p> : (
                  <table>
                    <thead><tr>{['الصنف', 'الكمية المسجّلة', 'الكمية الفعلية', 'الفرق', 'الحفظ'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                    <tbody>
                      {countedItems.map(item => {
                        const draft = drafts[item.id] ?? ''
                        const counted = Number(draft)
                        const valid = draft !== '' && Number.isFinite(counted) && counted >= 0 && counted <= 1_000_000_000
                        const difference = counted - quantityOf(item)
                        const saving = rowStatus[item.id]?.kind === 'saving'
                        return (
                          <tr key={item.id}>
                            <td>{item.name}{item.unit && <small>{item.unit}</small>}</td>
                            <td>{formatQuantity.format(quantityOf(item))}</td>
                            <td>
                              <input type="number" inputMode="decimal" min="0" max="1000000000" step="any" disabled={saving}
                                aria-label={`الكمية الفعلية لـ ${item.name}`} className={`${styles.field} ${styles.countField}`} value={draft}
                                onChange={event => {
                                  setDrafts(previous => ({ ...previous, [item.id]: event.target.value }))
                                  setRowStatus(previous => ({ ...previous, [item.id]: undefined }))
                                }}
                                onKeyDown={event => { if (event.key === 'Enter' && valid) void changeQuantity(item, counted, true) }} />
                            </td>
                            <td><bdi>{valid ? `${difference > 0 ? '+' : ''}${formatQuantity.format(difference)}` : '—'}</bdi></td>
                            <td>
                              <button type="button" aria-label={`حفظ جرد ${item.name}`} className={styles.primary} disabled={!valid || saving}
                                onClick={() => void changeQuantity(item, counted, true)}>حفظ</button>
                              {statusMessage(item.id)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          ) : (
            items.length === 0 ? <p className={styles.empty}>لا توجد منتجات في المخزون</p> : (
              <div className={styles.inventory}>
                {items.map(item => {
                  const qty = quantityOf(item)
                  const saving = rowStatus[item.id]?.kind === 'saving'
                  return (
                    <article key={item.id} className={styles.card}>
                      <header className={styles.cardHead}>
                        <div><h2>{item.name}</h2>{item.category && <p className={styles.muted}>{item.category}</p>}</div>
                        {(qty === 0 || isLow(item)) && <AlertTriangle size={16} color={qty === 0 ? '#ae3126' : '#9d5b12'} aria-label={qty === 0 ? 'نفد من المخزون' : 'ينفد قريبًا'} />}
                      </header>
                      <div className={styles.cardFooter}>
                        <div className={styles.controls}>
                          <button type="button" aria-label={`إنقاص كمية ${item.name}`} disabled={qty === 0 || saving} onClick={() => void changeQuantity(item, Math.max(0, qty - 1))}>−</button>
                          <strong>{formatQuantity.format(qty)}</strong>
                          <button type="button" aria-label={`زيادة كمية ${item.name}`} disabled={saving} onClick={() => void changeQuantity(item, qty + 1)}>+</button>
                        </div>
                        <span className={styles.muted}>{item.unit || 'قطعة'} · {formatCurrency(Number(item.value))}</span>
                      </div>
                      {statusMessage(item.id)}
                    </article>
                  )
                })}
              </div>
            )
          )}
        </>
      )}

      {formId && (
        <Modal title="منتج جديد" onClose={closeForm}>
          <form className={styles.form} onSubmit={handleSubmit} aria-busy={loading}>
            {FORM_FIELDS.map(field => (
              <label key={field.key}>{field.label}
                <input className={styles.field} disabled={loading} value={form[field.key]}
                  {...('numeric' in field
                    ? { type: 'number', inputMode: 'decimal' as const, min: '0', max: '1000000000', step: 'any' }
                    : { type: 'text', required: 'required' in field, maxLength: field.maxLength })}
                  onChange={event => setForm({ ...form, [field.key]: event.target.value })} />
              </label>
            ))}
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
