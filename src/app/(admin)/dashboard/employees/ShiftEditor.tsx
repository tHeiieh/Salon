'use client'

import { useState } from 'react'
import type { EmployeeSchedule } from '@/types'
import { saveShifts } from './actions'

type Shift = Pick<EmployeeSchedule, 'day_of_week' | 'start_time' | 'end_time' | 'is_working'>

export function ShiftEditor({ employeeId, schedules, days }: { employeeId: string; schedules: Shift[]; days: string[] }) {
  const [draft, setDraft] = useState<Shift[] | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function edit() {
    setMessage('')
    setDraft(days.map((_, i) => {
      const shift = schedules.find(row => row.day_of_week === i)
      return {
        day_of_week: i, is_working: shift?.is_working ?? false,
        start_time: shift?.start_time.slice(0, 5) ?? '09:00',
        end_time: shift?.end_time.slice(0, 5) ?? '17:00',
      }
    }))
  }

  function change(index: number, patch: Partial<Shift>) {
    setDraft(rows => rows?.map((row, i) => i === index ? { ...row, ...patch } : row) ?? null)
    setMessage('')
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const result = await saveShifts(employeeId, draft)
      setMessage(result.error || 'تم حفظ الشيفتات')
      if (!result.error) setDraft(null)
    } catch {
      setMessage('تعذر الاتصال. حاولي الحفظ مرة أخرى.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-4 border-t border-gray-100 pt-3 text-sm">
      {draft ? (
        <form onSubmit={save}>
          <fieldset disabled={saving}>
            <legend className="mb-2 font-semibold">أوقات العمل الأسبوعية</legend>
            {draft.map((shift, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 py-1">
                <label className="flex w-20 items-center gap-2">
                  <input type="checkbox" checked={shift.is_working} onChange={e => change(i, { is_working: e.target.checked })} />
                  {days[i]}
                </label>
                {shift.is_working ? (
                  <>
                    <input aria-label={`بداية شيفت ${days[i]}`} className="rounded border px-1" type="time" required value={shift.start_time} onChange={e => change(i, { start_time: e.target.value })} />
                    <span>إلى</span>
                    <input aria-label={`نهاية شيفت ${days[i]}`} className="rounded border px-1" type="time" required value={shift.end_time} onChange={e => change(i, { end_time: e.target.value })} />
                  </>
                ) : <span className="text-gray-500">إجازة</span>}
              </div>
            ))}
            <div className="mt-3 flex gap-4">
              <button className="rounded-lg bg-[#985f56] px-4 py-1.5 text-white" type="submit">{saving ? 'جارٍ الحفظ…' : 'حفظ'}</button>
              <button type="button" onClick={() => { setDraft(null); setMessage('') }}>إلغاء</button>
            </div>
          </fieldset>
        </form>
      ) : <button className="font-semibold text-[#985f56]" onClick={edit}>تعديل الشيفتات</button>}
      <p role="status" className="mt-1">{message}</p>
    </div>
  )
}
