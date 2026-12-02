import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { reports, reportsPath } from './catalog'
import ui from '../operations.module.css'
import styles from './reports.module.css'

export default async function ReportsPage() {
  await getSalonDashboardContext()

  return (
    <div className={ui.page}>
      <header className={ui.heading}>
        <div>
          <p className={ui.eyebrow}>REPORTS</p>
          <h1>التقارير</h1>
          <p className={styles.subtitle}>اختاري تقريرًا لمراجعة الأرقام وتصفية السجلات.</p>
        </div>
      </header>
      <div className={styles.catalog}>
        {Object.entries(reports).map(([slug, report]) => (
          <Link key={slug} className={styles.reportCard} href={`${reportsPath}/${slug}`}>
            <span className={styles.icon}><report.icon size={22} aria-hidden="true" /></span>
            <div>
              <h2>تقرير {report.title}</h2>
              <p>{report.description}</p>
            </div>
            <span className={styles.cardAction}>عرض التقرير <ArrowLeft size={15} aria-hidden="true" /></span>
          </Link>
        ))}
      </div>
    </div>
  )
}
