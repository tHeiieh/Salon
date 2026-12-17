'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Modal, FormActions } from '@/components/dashboard/Modal'
import { STAFF_JOBS, STAFF_JOB_KEYS, type StaffJob } from '@/lib/staff-jobs'
import { saveEmployee, deleteEmployee } from './actions'
import { ShiftEditor } from './ShiftEditor'
import type { Shift } from './ShiftEditor'
import styles from '../operations.module.css'

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const EMPTY_FORM = { name_ar: '', name_en: '', phone: '', job: 'specialist' as StaffJob, is_active: true }

export type TeamEmployee = {
  id: string
  name_en: string | null
  phone: string | null
  schedules: Shift[] | null
}

type Member = { id: string; name: string; job: StaffJob; active: boolean; employee: TeamEmployee | null }

export function EmployeesClient({ members, loadFailed = false }: { members: Member[]; loadFailed?: boolean }) {
  const [jobFilter, setJobFilter] = useState<StaffJob | ''>('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<{ id: string; creating: boolean } | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()
  const [confirmDelete, setConfirmDelete] = useState<Member | null>(null)

  const term = search.trim().toLowerCase()
  const visible = members.filter(member => (!jobFilter || member.job === jobFilter)
    && (!term || [member.name, member.employee?.name_en, member.employee?.phone]
      .some(value => value?.toLowerCase().includes(term))))

  function openAdd() {
    setForm({ ...EMPTY_FORM, job: jobFilter || 'specialist' })
    setError('')
    setNotice('')
    setModal({ id: crypto.randomUUID(), creating: true })
  }

  function openEdit(member: Member) {
    if (!member.employee) return
    setForm({
      name_ar: member.name, name_en: member.employee.name_en ?? '', phone: member.employee.phone ?? '',
      job: member.job, is_active: member.active,
    })
    setError('')
    setNotice('')
    setModal({ id: member.employee.id, creating: false })
  }

  function closeModal() {
    if (!pending) {
      setModal(null)
      setConfirmDelete(null)
      setError('')
    }
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modal || pending) return
    setError('')
    startTransition(async () => {
      try {
        const result = await saveEmployee(modal.id, form, modal.creating)
        if ('error' in result) return setError(result.error ?? 'تعذّر حفظ الموظف.')
        setModal(null)
        setNotice('تم حفظ الموظف.')
      } catch {
        setError('تعذّر حفظ الموظف. حاول مرة أخرى.')
      }
    })
  }

  function handleDelete() {
    const id = confirmDelete?.employee?.id
    if (!id || pending) return
    setError('')
    startTransition(async () => {
      try {
        const result = await deleteEmployee(id)
        if ('error' in result) return setError(result.error ?? 'تعذّر حذف الموظف.')
        setConfirmDelete(null)
        setNotice('تم حذف الموظف.')
      } catch {
        setError('تعذّر حذف الموظف. حاول مرة أخرى.')
      }
    })
  }

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div><p className={styles.eyebrow}>TEAM</p><h1>الموظفون</h1></div>
        <button type="button" className={styles.primary} onClick={openAdd} disabled={loadFailed}><Plus size={16} aria-hidden="true" />إضافة موظف</button>
      </header>

      {loadFailed ? <p role="alert" className={styles.error}>تعذّر تحميل فريق الصالون. حدّث الصفحة للمحاولة مرة أخرى.</p> : (
        <>
          {notice && <p role="status" className={styles.success}>{notice}</p>}
          <section className={styles.report} aria-labelledby="team-report">
            <div className={styles.reportHeader}><div><h2 id="team-report">فريق العمل</h2><p>{visible.length} من {members.length} موظف</p></div></div>
            <div className={styles.filters} role="group" aria-label="فلاتر الموظفين">
              <label>بحث<input className={styles.field} type="search" value={search} placeholder="الاسم أو رقم الجوال" onChange={event => setSearch(event.target.value)} /></label>
              <label>الدور الوظيفي<select className={styles.field} value={jobFilter} onChange={event => setJobFilter(event.target.value as StaffJob | '')}>
                <option value="">كل الأدوار</option>
                {STAFF_JOB_KEYS.map(job => <option key={job} value={job}>{STAFF_JOBS[job]}</option>)}
              </select></label>
            </div>
            <div className={styles.reportTable}>
              {visible.length ? <table>
                <thead><tr>{['الموظف', 'الدور الوظيفي', 'الحالة', 'أيام العمل', 'الإجراءات'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>
                  {visible.map(member => {
                    const workingDays = member.employee?.schedules?.filter(day => day.is_working)
                      .map(day => DAYS[day.day_of_week]).filter(Boolean)
                    return (
                      <tr key={member.id}>
                        <td><strong>{member.name}</strong>{member.employee?.phone && <small><bdi>{member.employee.phone}</bdi></small>}</td>
                        <td>{STAFF_JOBS[member.job]}</td>
                        <td><span className={styles.paymentBadge} data-status={member.active ? 'paid' : 'unpaid'}>{member.active ? 'نشط' : 'غير نشط'}</span></td>
                        <td>{member.job === 'specialist' && member.employee ? (
                          <ShiftEditor
                            employeeId={member.employee.id}
                            employeeName={member.name}
                            schedules={member.employee.schedules ?? []}
                            canEdit
                          />
                        ) : workingDays?.length ? workingDays.join('، ') : '—'}</td>
                        <td>
                          {member.employee ? <div className={styles.controls}>
                            <button type="button" className={styles.secondary} onClick={() => openEdit(member)} aria-label={`تعديل ${member.name}`}><Pencil size={14} aria-hidden="true" />تعديل</button>
                            <button type="button" className={styles.secondary} onClick={() => { setError(''); setNotice(''); setConfirmDelete(member) }} aria-label={`حذف ${member.name}`}><Trash2 size={14} aria-hidden="true" /></button>
                          </div> : <span className={styles.muted}>حساب مستخدم</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table> : <p className={styles.empty}>{members.length ? 'لا يوجد موظفون مطابقون.' : 'لا يوجد موظفون مسجلون.'}</p>}
            </div>
          </section>
        </>
      )}

      {modal && (
        <Modal title={modal.creating ? 'إضافة موظف' : 'تعديل موظف'} onClose={closeModal}>
          <form className={styles.form} onSubmit={handleSave} aria-busy={pending}>
            <label>الاسم بالعربية<input className={styles.field} value={form.name_ar} maxLength={160} required autoFocus disabled={pending}
              onChange={event => setForm({ ...form, name_ar: event.target.value })} /></label>
            <label>الدور الوظيفي<select className={styles.field} value={form.job} disabled={pending}
              onChange={event => setForm({ ...form, job: event.target.value as StaffJob })}>
              {STAFF_JOB_KEYS.map(job => <option key={job} value={job}>{STAFF_JOBS[job]}</option>)}
            </select></label>
            <label>الاسم بالإنجليزية<input className={styles.field} value={form.name_en} maxLength={160} dir="ltr" disabled={pending}
              onChange={event => setForm({ ...form, name_en: event.target.value })} /></label>
            <label>رقم الجوال<input className={styles.field} type="tel" value={form.phone} maxLength={30} dir="ltr" disabled={pending}
              onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
            <label>الحالة<select className={styles.field} value={form.is_active ? 'active' : 'inactive'} disabled={pending}
              onChange={event => setForm({ ...form, is_active: event.target.value === 'active' })}>
              <option value="active">نشط</option><option value="inactive">غير نشط</option>
            </select></label>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <FormActions onCancel={closeModal} loading={pending} submitLabel="حفظ" />
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="حذف موظف" onClose={closeModal} maxWidth={380}>
          <p>حذف سجل <strong>{confirmDelete.name}</strong> من فريق العمل؟</p>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <div className={styles.formButtons}>
            <button type="button" className={styles.primary} onClick={handleDelete} disabled={pending}>حذف</button>
            <button type="button" className={styles.secondary} onClick={closeModal} disabled={pending}>إلغاء</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
