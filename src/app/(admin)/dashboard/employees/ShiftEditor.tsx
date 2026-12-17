'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { FormActions, Modal } from '@/components/dashboard/Modal'
import type { EmployeeSchedule } from '@/types'
import { saveShifts } from './actions'
import styles from './shifts.module.css'

export type Shift = Pick<EmployeeSchedule, 'day_of_week' | 'start_time' | 'end_time' | 'is_working'>

const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

function minutes(clock: string) {
  const [hours, minutes] = clock.split(':').map(Number)
  return hours * 60 + minutes
}

export function ShiftEditor({ employeeId, employeeName, schedules, canEdit }: {
  employeeId: string
  employeeName: string
  schedules: Shift[]
  canEdit: boolean
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<Shift[] | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  const week = days.map((_, day) => {
    const shift = schedules.find(row => row.day_of_week === day)
    return {
      day_of_week: day,
      is_working: shift?.is_working ?? false,
      start_time: shift?.start_time.slice(0, 5) ?? '09:00',
      end_time: shift?.end_time.slice(0, 5) ?? '17:00',
    }
  })

  const workingDays = week.filter(shift => shift.is_working)
  const weeklyMinutes = workingDays.reduce((total, shift) => total + Math.max(0, minutes(shift.end_time) - minutes(shift.start_time)), 0)

  function edit() {
    setError('')
    setDraft(week)
  }

  function close() {
    if (!saving) setDraft(null)
  }

  function change(day: number, patch: Partial<Shift>) {
    setDraft(rows => rows?.map(row => row.day_of_week === day ? { ...row, ...patch } : row) ?? null)
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || saving) return
    const invalid = draft.find(shift => shift.is_working && shift.end_time <= shift.start_time)
    if (invalid) {
      setError(`يجب أن يكون وقت نهاية شيفت ${days[invalid.day_of_week]} بعد وقت البداية.`)
      return
    }
    setSaving(true)
    try {
      const result = await saveShifts(employeeId, draft)
      if (result.error) {
        setError(result.error)
        return
      }
      setSaved(true)
      setDraft(null)
      router.refresh()
    } catch {
      setError('تعذر الاتصال. حاول الحفظ مرة أخرى.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.schedule}>
      {workingDays.length > 0 ? (
        <>
          <ul className={styles.hours} aria-label={`ساعات عمل ${employeeName}`}>
            {workingDays.map(shift => (
              <li key={shift.day_of_week}>
                <span>{days[shift.day_of_week]}</span>
                <bdi>{shift.start_time} – {shift.end_time}</bdi>
              </li>
            ))}
          </ul>
          <p className={styles.total}>{Math.floor(weeklyMinutes / 60)} ساعة{weeklyMinutes % 60 > 0 && ` و${weeklyMinutes % 60} دقيقة`} أسبوعيًا</p>
        </>
      ) : <span>لا توجد ساعات عمل محددة</span>}
      {canEdit && (
        <button className={styles.edit} type="button" onClick={edit} aria-label={`تعديل ساعات عمل ${employeeName}`}>
          تعديل ساعات العمل
        </button>
      )}
      {saved && <small role="status">تم حفظ ساعات العمل</small>}

      {draft && (
        <Modal title={`ساعات عمل ${employeeName}`} onClose={close} maxWidth={540}>
          <form onSubmit={save} aria-busy={saving}>
            <p className={styles.description}>حدد أيام الدوام وساعة البداية والنهاية لكل يوم بتوقيت الرياض.</p>
            <fieldset className={styles.days} disabled={saving}>
              <legend className="sr-only">الشيفت الأسبوعي</legend>
              {draft.map(shift => (
                <div key={shift.day_of_week} className={styles.day}>
                  <label className={styles.dayLabel}>
                    <input type="checkbox" checked={shift.is_working}
                      onChange={event => change(shift.day_of_week, { is_working: event.target.checked })} />
                    {days[shift.day_of_week]}
                  </label>
                  {shift.is_working ? (
                    <div className={styles.timeFields}>
                      <label>من
                        <input aria-label={`بداية شيفت ${days[shift.day_of_week]}`} type="time" required step={60}
                          value={shift.start_time} onChange={event => change(shift.day_of_week, { start_time: event.target.value })} />
                      </label>
                      <label>إلى
                        <input aria-label={`نهاية شيفت ${days[shift.day_of_week]}`} type="time" required step={60}
                          value={shift.end_time} onChange={event => change(shift.day_of_week, { end_time: event.target.value })} />
                      </label>
                    </div>
                  ) : <span className={styles.description}>إجازة</span>}
                </div>
              ))}
            </fieldset>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <FormActions onCancel={close} loading={saving} submitLabel="حفظ ساعات العمل" />
          </form>
        </Modal>
      )}
    </div>
  )
}
