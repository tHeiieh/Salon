export const STAFF_JOBS = {
  specialist: 'أخصائية',
  cashier: 'كاشير',
  reception: 'استقبال',
  manager: 'مدير',
  cleaning: 'نظافة',
  assistant: 'مساعد صالون',
  admin: 'طاقم الإدارة',
  other: 'أخرى',
} as const

export type StaffJob = keyof typeof STAFF_JOBS
export const STAFF_JOB_KEYS = Object.keys(STAFF_JOBS) as StaffJob[]

const JOB_PREFIX = 'salon-job:'
const nonBookableTags = STAFF_JOB_KEYS.filter(job => job !== 'specialist').map(job => JOB_PREFIX + job)

// Historical employee records are specialists. Reserve one array entry for other job roles.
export function getStaffJob(specializations: string[] | null | undefined): StaffJob {
  const marker = specializations?.find(value => nonBookableTags.includes(value))
  return marker ? marker.slice(JOB_PREFIX.length) as StaffJob : 'specialist'
}

export function setStaffJob(specializations: string[] | null | undefined, job: StaffJob): string[] | null {
  const entries = (specializations ?? []).filter(value => !value.startsWith(JOB_PREFIX))
  if (job !== 'specialist') entries.push(JOB_PREFIX + job)
  return entries.length || specializations ? entries : null
}

export const BOOKABLE_STAFF_FILTER = 'specializations.is.null,specializations.not.ov.{' + nonBookableTags.join(',') + '}'
