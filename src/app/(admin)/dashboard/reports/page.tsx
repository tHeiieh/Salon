import Link from 'next/link'
import { ArrowLeft, FlaskConical } from 'lucide-react'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { reportHref, reports, reportsPath, type SearchParams } from './catalog'
import { DemoNotice } from './DemoNotice'
import ui from '../operations.module.css'
import styles from './reports.module.css'

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await getSalonDashboardContext()
  const demo = (await searchParams).demo === '1'

  return (
    <div className={ui.page}>
      <header className={ui.heading}>
        <div>
          <p className={ui.eyebrow}>REPORTS</p>
          <h1>التقارير</h1>
          <p className={styles.subtitle}>اختاري تقريرًا لمراجعة الأرقام وتصفية السجلات.</p>
        </div>
        {!demo && <Link className={ui.secondary} href={reportHref(reportsPath, true)}>
          <FlaskConical size={16} aria-hidden="true" /> تجربة ببيانات نموذجية
        </Link>}
      </header>
      {demo && <DemoNotice exitHref={reportsPath} />}
      <div className={styles.catalog}>
        {Object.entries(reports).map(([slug, report]) => (
          <Link key={slug} className={styles.reportCard} href={reportHref(`${reportsPath}/${slug}`, demo)}>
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
