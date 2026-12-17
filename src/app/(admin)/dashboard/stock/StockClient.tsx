'use client'

import { useState, type FormEvent } from 'react'
import { AlertTriangle, ClipboardCheck, LockKeyhole, Plus, Receipt, Trash2 } from 'lucide-react'
import { Modal } from '@/components/dashboard/Modal'
import { calculateVAT, formatCurrency, VAT_RATE } from '@/lib/utils'
import { lockStocktake, processStockPaymentBill, saveStockCount, saveStockItem, unlockStocktake } from './actions'
import type { StockItem } from './stock'
import styles from '../operations.module.css'

const EMPTY_FORM = { name: '', category: '', quantity: '', unit: 'قطعة', value: '', alertThreshold: '' }
const CATEGORIES = ['العناية بالشعر', 'المكياج', 'الأظافر', 'العناية بالبشرة', 'مستلزمات الصالون', 'التعقيم والنظافة', 'أخرى']
const UNITS = ['قطعة', 'عبوة', 'علبة', 'زجاجة', 'كرتون', 'طقم', 'كيس', 'زوج', 'لتر', 'مل', 'كجم', 'جرام']
const QUANTITY_FIELDS = [
  { key: 'quantity', label: 'الكمية' },
  { key: 'value', label: 'سعر المنتج قبل الضريبة (ر.س)' },
  { key: 'alertThreshold', label: 'حد تنبيه انخفاض المخزون' },
] as const
const formatQuantity = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 6 })

type RowStatus = { kind: 'saving' | 'success' | 'error'; message: string }

function quantityOf(item: StockItem) {
  return Number(item.quantity ?? 0)
}

function isLow(item: StockItem) {
  return item.alert_threshold !== null && quantityOf(item) > 0 && quantityOf(item) <= Number(item.alert_threshold)
}

type BillRow = { mode: 'existing' | 'new'; id: string; name: string; price: string; quantity: string; unit: string }
const EMPTY_BILL_ROW = (): BillRow => ({ mode: 'existing', id: '', name: '', price: '', quantity: '1', unit: 'قطعة' })

export function StockClient({ items: initial, loadFailed }: { items: StockItem[]; loadFailed: boolean }) {
  const [items, setItems] = useState(initial)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formId, setFormId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [billOpen, setBillOpen] = useState(false)
  const [billRows, setBillRows] = useState<BillRow[]>([])
  const [billError, setBillError] = useState<string | null>(null)
  const [billLoading, setBillLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [countMode, setCountMode] = useState(false)
  const [showUnlock, setShowUnlock] = useState(false)
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [rowStatus, setRowStatus] = useState<Record<string, RowStatus | undefined>>({})
  const [search, setSearch] = useState('')
  const categoryOptions = [...new Set([...CATEGORIES, ...items.flatMap(item => item.category ? [item.category] : [])])]
  const unitOptions = [...new Set([...UNITS, ...items.flatMap(item => item.unit ? [item.unit] : [])])]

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
      setNotice(`تم حفظ المنتج وتسجيل مصروف بقيمة ${formatCurrency(result.totals.totalAmount)}.`)
    } catch {
      setError('تعذّر الاتصال لحفظ المنتج. حاول مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  function openPinPrompt() {
    setPin('')
    setPinError('')
    setShowUnlock(true)
  }

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (unlocking) return
    setUnlocking(true)
    setPinError('')
    try {
      const response = await unlockStocktake(pin)
      if ('error' in response) {
        setPinError(response.error)
        return
      }
      setPin('')
      setShowUnlock(false)
      setCountMode(true)
    } catch {
      setPinError('تعذّر فتح الجرد. حاول مرة أخرى.')
    } finally {
      setUnlocking(false)
    }
  }

  async function closeStocktake() {
    setCountMode(false)
    try {
      await lockStocktake()
    } catch {
      setNotice('تعذّر إنهاء جلسة الجرد على الخادم، وستنتهي تلقائيًا.')
    }
  }

  async function changeQuantity(item: StockItem, counted: number) {
    if (rowStatus[item.id]?.kind === 'saving') return
    setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'saving', message: 'جارٍ الحفظ…' } }))
    try {
      const result = await saveStockCount({ id: item.id, expected: item.quantity === null ? null : quantityOf(item), counted })
      if ('error' in result) {
        if (result.current) replaceItem(result.current)
        if (result.locked) {
          setCountMode(false)
          openPinPrompt()
          setPinError(result.error)
        }
        setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'error', message: result.error } }))
        return
      }
      replaceItem(result.item)
      setDrafts(previous => ({ ...previous, [item.id]: '' }))
      setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'success', message: 'تم حفظ الكمية.' } }))
    } catch {
      setRowStatus(previous => ({ ...previous, [item.id]: { kind: 'error', message: 'تعذّر الاتصال لحفظ الكمية. حاول مرة أخرى.' } }))
    }
  }

  function openBill() {
    const firstAvailable = items.find(i => quantityOf(i) > 0) ?? items[0]
    const firstRow = EMPTY_BILL_ROW()
    if (firstAvailable) firstRow.id = firstAvailable.id
    setBillRows(firstAvailable ? [firstRow] : [])
    setBillError(null)
    setBillOpen(true)
  }

  function addBillRow(mode: BillRow['mode']) {
    const row = EMPTY_BILL_ROW()
    row.mode = mode
    if (mode === 'existing' && items[0]) row.id = items[0].id
    setBillRows(previous => [...previous, row])
  }

  function updateBillRow(index: number, patch: Partial<BillRow>) {
    setBillRows(previous => previous.map((row, i) => i === index ? { ...row, ...patch } : row))
  }

  function billUnitPrice(row: BillRow) {
    return row.mode === 'new'
      ? Number(row.price) || 0
      : Number(items.find(item => item.id === row.id)?.value ?? 0)
  }

  async function submitBill(e: FormEvent) {
    e.preventDefault()
    setBillError(null)
    const payload: Array<{ id?: string; name?: string; price?: number; quantity: number; unit?: string }> = []
    for (const row of billRows) {
      const qty = Number(row.quantity)
      if (!Number.isFinite(qty) || qty <= 0) {
        setBillError('أدخل كمية صحيحة أكبر من صفر لكل منتج.')
        return
      }
      if (row.mode === 'new') {
        const price = Number(row.price)
        if (!row.name.trim() || !Number.isFinite(price) || price <= 0) {
          setBillError('أدخل اسم المنتج الجديد وسعره قبل الضريبة.')
          return
        }
        payload.push({ name: row.name.trim(), price, quantity: qty, unit: row.unit.trim() || 'قطعة' })
      } else {
        if (!row.id) {
          setBillError('اختر منتجاً من المخزون لكل سطر.')
          return
        }
        payload.push({ id: row.id, quantity: qty })
      }
    }
    if (payload.length === 0) {
      setBillError('أضف منتجاً واحداً على الأقل.')
      return
    }
    setBillLoading(true)
    try {
      const result = await processStockPaymentBill({ items: payload })
      if ('error' in result) {
        setBillError(result.error)
        return
      }
      for (const updated of result.updatedItems) replaceItem(updated)
      setBillOpen(false)
      setNotice(`تم تسجيل الفاتورة وإضافة المصروف بقيمة ${formatCurrency(result.totals.totalAmount)}.`)
    } catch {
      setBillError('تعذّر إتمام الفاتورة. حاول مرة أخرى.')
    } finally {
      setBillLoading(false)
    }
  }

  const billBeforeTax = billRows.reduce((sum, row) => {
    return sum + billUnitPrice(row) * (Number(row.quantity) || 0)
  }, 0)
  const billVat = calculateVAT(billBeforeTax)
  const billTotal = Math.round((billBeforeTax + billVat) * 100) / 100

  const productUnitPrice = Number(form.value) || 0
  const productBeforeTax = Math.round(productUnitPrice * (Number(form.quantity) || 0) * 100) / 100
  const productVat = calculateVAT(productBeforeTax)
  const productTotal = Math.round((productBeforeTax + productVat) * 100) / 100
  const productUnitWithVat = Math.round(productUnitPrice * (1 + VAT_RATE) * 100) / 100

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
          <button type="button" className={styles.secondary} onClick={openBill} disabled={loadFailed || items.length === 0}>
            <Receipt size={16} aria-hidden="true" />فاتورة دفع
          </button>
          <button type="button" className={styles.secondary} onClick={() => countMode ? void closeStocktake() : openPinPrompt()} disabled={loadFailed}>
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
                                onKeyDown={event => { if (event.key === 'Enter' && valid) void changeQuantity(item, counted) }} />
                            </td>
                            <td><bdi>{valid ? `${difference > 0 ? '+' : ''}${formatQuantity.format(difference)}` : '—'}</bdi></td>
                            <td>
                              <button type="button" aria-label={`حفظ جرد ${item.name}`} className={styles.primary} disabled={!valid || saving}
                                onClick={() => void changeQuantity(item, counted)}>حفظ</button>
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
                  return (
                    <article key={item.id} className={styles.card}>
                      <header className={styles.cardHead}>
                        <div><h2>{item.name}</h2>{item.category && <p className={styles.muted}>{item.category}</p>}</div>
                        {(qty === 0 || isLow(item)) && <AlertTriangle size={16} color={qty === 0 ? '#ae3126' : '#9d5b12'} aria-label={qty === 0 ? 'نفد من المخزون' : 'ينفد قريبًا'} />}
                      </header>
                      <div className={styles.cardFooter}>
                        <span className={styles.stockQuantity}><strong>{formatQuantity.format(qty)}</strong> {item.unit || 'قطعة'}</span>
                        <bdi className={styles.amount}>{formatCurrency(Number(item.value))}</bdi>
                      </div>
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
            <label>اسم المنتج<input className={styles.field} value={form.name} maxLength={160} required disabled={loading}
              onChange={event => setForm({ ...form, name: event.target.value })} /></label>
            <div className={styles.formPair}>
              <label>الفئة<select className={styles.field} value={form.category} disabled={loading} onChange={event => setForm({ ...form, category: event.target.value })}>
                <option value="">اختر الفئة</option>{categoryOptions.map(category => <option key={category}>{category}</option>)}
              </select></label>
              <label>الوحدة<select className={styles.field} value={form.unit} disabled={loading} onChange={event => setForm({ ...form, unit: event.target.value })}>
                {unitOptions.map(unit => <option key={unit}>{unit}</option>)}
              </select></label>
            </div>
            {QUANTITY_FIELDS.map(field => (
              <label key={field.key}>{field.label}
                <input className={styles.field} disabled={loading} value={form[field.key]} type="number" inputMode="decimal" min="0" max="1000000000" step="any"
                  onChange={event => setForm({ ...form, [field.key]: event.target.value })} />
              </label>
            ))}
            <div className={styles.billSummary}>
              <div><span>نوع المصروف (Expense Type)</span><strong>مشتريات (Purchases)</strong></div>
              <div><span>ضريبة قابلة للخصم (Tax-deductible)</span><strong>TRUE</strong></div>
              <div><span>المبلغ قبل الضريبة (Amount before tax)</span><strong>{formatCurrency(productBeforeTax)}</strong></div>
              <div><span>ضريبة القيمة المضافة (VAT {Math.round(VAT_RATE * 100)}%)</span><strong>{formatCurrency(productVat)}</strong></div>
              <div><span>سعر الوحدة شامل الضريبة</span><strong>{formatCurrency(productUnitWithVat)}</strong></div>
              <div><span>الإجمالي شامل الضريبة (Total incl. tax)</span><strong>{formatCurrency(productTotal)}</strong></div>
            </div>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formButtons}>
              <button type="submit" className={styles.primary} disabled={loading}>{loading ? 'جارٍ الحفظ…' : 'حفظ'}</button>
              <button type="button" className={styles.secondary} onClick={closeForm} disabled={loading}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
      {showUnlock && (
        <Modal title="فتح جرد المخزون" onClose={() => { if (!unlocking) setShowUnlock(false) }}>
          <form className={styles.form} onSubmit={handleUnlock} aria-busy={unlocking}>
            <label>رمز الجرد<input className={styles.field} type="password" inputMode="numeric" autoComplete="off"
              value={pin} onChange={event => setPin(event.target.value)} maxLength={32} required autoFocus disabled={unlocking} /></label>
            {pinError && <p role="alert" className={styles.error}>{pinError}</p>}
            <div className={styles.formButtons}>
              <button className={styles.primary} type="submit" disabled={unlocking}><LockKeyhole size={15} aria-hidden="true" />{unlocking ? 'جارٍ التحقق…' : 'فتح الجرد'}</button>
              <button className={styles.secondary} type="button" onClick={() => setShowUnlock(false)} disabled={unlocking}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
      {billOpen && (
        <Modal title="فاتورة دفع" onClose={() => { if (!billLoading) setBillOpen(false) }}>
          <form className={styles.form} onSubmit={submitBill} aria-busy={billLoading}>
            {billRows.map((row, idx) => {
              const unitPrice = billUnitPrice(row)
              const lineTotal = Math.round(unitPrice * (Number(row.quantity) || 0) * 100) / 100
              return (
                <div key={idx} className={styles.billRow}>
                  {row.mode === 'new' ? (
                    <div className={styles.billProduct}>
                      <input className={styles.field} value={row.name} maxLength={160} disabled={billLoading}
                        onChange={event => updateBillRow(idx, { name: event.target.value })}
                        placeholder="اسم المنتج الجديد" aria-label="اسم المنتج الجديد" />
                      <span className={styles.billPill}>سعر جديد</span>
                    </div>
                  ) : (
                    <div className={styles.billProduct}>
                      <select className={styles.field} value={row.id} disabled={billLoading}
                        onChange={event => updateBillRow(idx, { id: event.target.value })} aria-label="المنتج">
                        {items.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name} (المتوفر: {formatQuantity.format(quantityOf(item))} {item.unit})
                          </option>
                        ))}
                      </select>
                      <span className={styles.billPill}>{formatCurrency(unitPrice)}</span>
                    </div>
                  )}
                  {row.mode === 'new' && (
                    <div className={styles.formPair}>
                      <label>السعر قبل الضريبة<input className={styles.field} type="number" inputMode="decimal" min="0.01" step="any"
                        value={row.price} onChange={event => updateBillRow(idx, { price: event.target.value })}
                        disabled={billLoading} placeholder="100" /></label>
                      <label>الوحدة<input className={styles.field} value={row.unit} maxLength={30}
                        onChange={event => updateBillRow(idx, { unit: event.target.value })} disabled={billLoading} /></label>
                    </div>
                  )}
                  <div className={styles.billRowFooter}>
                    <label>الكمية<input className={styles.field} type="number" min="0.01" step="any" value={row.quantity}
                      onChange={event => updateBillRow(idx, { quantity: event.target.value })} disabled={billLoading} /></label>
                    <span className={styles.muted}>{formatCurrency(lineTotal)}</span>
                    {billRows.length > 1 && (
                      <button type="button" className={styles.secondary}
                        onClick={() => setBillRows(previous => previous.filter((_, i) => i !== idx))}
                        disabled={billLoading} aria-label="حذف السطر"><Trash2 size={15} /></button>
                    )}
                  </div>
                </div>
              )
            })}
            <div className={styles.controls}>
              <button type="button" className={styles.secondary} onClick={() => addBillRow('existing')}
                disabled={billLoading || items.length === 0}><Plus size={15} aria-hidden="true" />إضافة منتج من المخزون</button>
              <button type="button" className={styles.secondary} onClick={() => addBillRow('new')}
                disabled={billLoading}><Plus size={15} aria-hidden="true" />إضافة منتج جديد</button>
            </div>
            <div className={styles.billSummary}>
              <div><span>نوع المصروف</span><strong>مشتريات (Purchases)</strong></div>
              <div><span>ضريبة قابلة للخصم</span><strong>TRUE</strong></div>
              <div><span>المبلغ قبل الضريبة</span><strong>{formatCurrency(billBeforeTax)}</strong></div>
              <div><span>ضريبة القيمة المضافة ({Math.round(VAT_RATE * 100)}%)</span><strong>{formatCurrency(billVat)}</strong></div>
              <div><span>الإجمالي شامل الضريبة</span><strong>{formatCurrency(billTotal)}</strong></div>
            </div>
            {billError && <p role="alert" className={styles.error}>{billError}</p>}
            <div className={styles.formButtons}>
              <button className={styles.primary} type="submit" disabled={billLoading}>
                <Receipt size={15} aria-hidden="true" />{billLoading ? 'جارٍ الحفظ…' : 'تأكيد الدفع وتحديث المخزون وتسجيل المصروف'}
              </button>
              <button className={styles.secondary} type="button" onClick={() => setBillOpen(false)} disabled={billLoading}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
