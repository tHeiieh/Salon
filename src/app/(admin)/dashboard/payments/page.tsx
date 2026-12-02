import { ReportView } from '../reports/ReportView'
import type { SearchParams } from '../reports/catalog'

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <ReportView kind="payments" params={await searchParams} paymentsLedger />
}
