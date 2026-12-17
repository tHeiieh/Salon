import { NextRequest, NextResponse } from 'next/server'
import { getSalonDashboardContext } from '@/lib/server/getAuthContext'
import { isReportKind, type SearchParams } from '../../catalog'
import { getDateFilters, loadReport } from '../../report-data'

function csvCell(value: string) {
  const safeValue = /^[\t\r=+\-@]/.test(value) ? `'${value}` : value
  return `"${safeValue.replaceAll('"', '""')}"`
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params
  if (!isReportKind(kind)) return NextResponse.json({ error: 'Report not found' }, { status: 404 })

  const context = await getSalonDashboardContext()
  const search = Object.fromEntries(request.nextUrl.searchParams.entries()) as SearchParams
  const dates = getDateFilters(kind, search)
  if (dates.invalid) return NextResponse.json({ error: 'Invalid report date range' }, { status: 400 })

  try {
    const report = await loadReport(kind, context, search, dates.values.from ?? '', dates.values.to ?? '', search.demo === '1')
    const rows = [
      report.columns,
      ...report.rows.map(row => row.cells.map(cell => typeof cell === 'string' ? cell : cell.text)),
    ]
    const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="salon-report-${kind}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error(`Failed to export ${kind} report`, error)
    return NextResponse.json({ error: 'Could not export report' }, { status: 500 })
  }
}
