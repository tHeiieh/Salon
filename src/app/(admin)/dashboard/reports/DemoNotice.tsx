import Link from 'next/link'
import { FlaskConical } from 'lucide-react'
import ui from '../operations.module.css'
import styles from './reports.module.css'

export function DemoNotice({ exitHref }: { exitHref: string }) {
  return (
    <aside className={styles.demoNotice} aria-label="وضع التجربة">
      <div>
        <strong><FlaskConical size={17} aria-hidden="true" /> بيانات تجريبية</strong>
        <p>السجلات والمبالغ المعروضة أمثلة لتجربة الفلاتر والمؤشرات.</p>
      </div>
      <Link className={ui.secondary} href={exitHref}>الرجوع لبيانات الصالون</Link>
    </aside>
  )
}
