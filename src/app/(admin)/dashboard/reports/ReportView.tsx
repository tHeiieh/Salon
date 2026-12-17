import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { reportHref, reports, reportsPath, type ReportKind, type SearchParams } from './catalog'
import { DemoNotice } from './DemoNotice'
import { PrintReportButton } from './ReportActions'
import { getDateFilters, loadReport, param, type ReportData } from './report-data'
import ui from '../operations.module.css'
import styles from './reports.module.css'

const pageSize = 25
const formatNumber = new Intl.NumberFormat('ar-SA')

export async function ReportView({ kind, params, paymentsLedger = false }: { kind: ReportKind; params: SearchParams; paymentsLedger?: boolean }) {
  const context = await getSalonDashboardContext()
  const report = reports[kind]
  const path = paymentsLedger ? '/dashboard/payments' : `${reportsPath}/${kind}`
  const demo = params.demo === '1'
  const dates = getDateFilters(kind, params)
  let data: ReportData | undefined
  if (!dates.invalid) {
    try {
      data = await loadReport(kind, context, params, dates.values.from ?? '', dates.values.to ?? '', demo)
    } catch (error) {
      console.error(`Failed to load ${kind} report`, error)
    }
  }

  const filters = [...dates.filters, ...(data?.filters ?? [])]
  const values = new URLSearchParams()
  if (demo) values.set('demo', '1')
  for (const filter of filters) {
    const value = param(params, filter.name)
    if (value) values.set(filter.name, value)
  }
  const count = data?.rows.length ?? 0
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  const requestedPage = Number(param(params, 'page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1
  const start = (page - 1) * pageSize
  const pageUrl = (page: number) => {
    const query = new URLSearchParams(values)
    query.set('page', String(page))
    return `${path}?${query}`
  }

  return (
    <div className={ui.page}>
      <header className={ui.heading}>
        <div>
          <nav className={styles.breadcrumb} aria-label="مسار الصفحة">
            <Link href={reportHref(reportsPath, demo)}>التقارير</Link><ChevronLeft size={14} aria-hidden="true" />{report.title}
          </nav>
          <h1>{paymentsLedger ? 'سجل المدفوعات' : `تقرير ${report.title}`}</h1>
          <p className={styles.subtitle}>{report.description}</p>
        </div>
        <div className={`${ui.controls} ${styles.reportActions}`}>
          <Link className={ui.secondary} href={`/dashboard/reports/export/${kind}?${values.toString()}`}>تصدير CSV</Link>
          <PrintReportButton className={ui.secondary} />
          {(kind === 'payments' || kind === 'revenue') && (
            <Link className={ui.secondary} href={reportHref(`${reportsPath}/${kind === 'payments' ? 'revenue' : 'payments'}`, demo)}>
              {kind === 'payments' ? 'تقرير الإيرادات' : 'تقرير المدفوعات'}
            </Link>
          )}
          {!paymentsLedger && !demo && <Link className={ui.secondary} href={report.action}>{kind === 'revenue' ? 'فتح الكاشير' : `فتح ${report.title}`}</Link>}
        </div>
      </header>
      {demo && <DemoNotice exitHref={path} />}

      {data && (
        <dl className={ui.stats}>
          {data.stats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
        </dl>
      )}

      <section className={ui.report} aria-labelledby="report-rows">
        <div className={ui.reportHeader}>
          <h2 id="report-rows">السجلات</h2>
          {data && <p>{formatNumber.format(count)} سجل</p>}
        </div>
        {filters.length > 0 && (
          <form action={path} method="get" className={`${ui.filters} ${styles.filters}`} aria-label="فلاتر التقرير">
            {demo && <input type="hidden" name="demo" value="1" />}
            {filters.map(filter => {
              const dateValue = filter.name === 'from' ? dates.values.from : filter.name === 'to' ? dates.values.to : undefined
              return (
                <label key={filter.name}>
                  {filter.label}
                  {filter.options ? (
                    <select name={filter.name} className={ui.field} defaultValue={param(params, filter.name)}>
                      <option value="">الكل</option>
                      {filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  ) : (
                    <input name={filter.name} type={filter.type} className={ui.field} defaultValue={dateValue ?? param(params, filter.name)} maxLength={160} />
                  )}
                </label>
              )
            })}
            <div className={styles.filterActions}>
              <button className={ui.primary} type="submit">تطبيق</button>
              <Link className={ui.secondary} href={reportHref(path, demo)}>إعادة ضبط</Link>
            </div>
          </form>
        )}

        {dates.invalid ? <p role="alert" className={ui.error}>اختاري فترة صحيحة. تاريخ البداية لازم يكون قبل أو في نفس يوم النهاية.</p>
          : !data ? <p role="alert" className={ui.error}>تعذّر تحميل التقرير. حدّثي الصفحة وحاولي مرة أخرى.</p>
          : !count ? <p className={ui.empty}>لا توجد سجلات مطابقة للفلاتر الحالية.</p>
          : (
            <div className={`${ui.reportTable} ${styles.table}`} role="region" aria-label={`جدول ${report.title}`} tabIndex={0}>
              <table aria-labelledby="report-rows">
                <thead><tr>{data.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
                <tbody>
                  {data.rows.slice(start, start + pageSize).map(row => (
                    <tr key={row.id}>
                      {row.cells.map((cell, index) => (
                        <td key={data.columns[index]}>
                          {typeof cell === 'string' ? cell : 'href' in cell ? <Link href={cell.href}>{cell.text}</Link>
                            : <span className={styles.badge} data-tone={cell.tone}>{cell.text}</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {pageCount > 1 && (
          <nav className={ui.pagination} aria-label="صفحات التقرير">
            <span>صفحة {formatNumber.format(page)} من {formatNumber.format(pageCount)}</span>
            <div className={ui.controls}>
              {page > 1 && <Link className={ui.secondary} href={pageUrl(page - 1)}>السابق</Link>}
              {page < pageCount && <Link className={ui.secondary} href={pageUrl(page + 1)}>التالي</Link>}
            </div>
          </nav>
        )}
      </section>

      {!!data?.topServices?.length && (
        <section className={styles.insight}>
          <h2>أكثر الخدمات طلبًا</h2>
          <ul>{data.topServices.map(service => <li key={service.name}><span>{service.name}</span><b>{formatNumber.format(service.count)}</b></li>)}</ul>
        </section>
      )}
      {data?.note && <p className={styles.subtitle}>{data.note}</p>}
    </div>
  )
}
