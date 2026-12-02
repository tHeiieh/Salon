import { notFound } from 'next/navigation'
import { isReportKind, type SearchParams } from '../catalog'
import { ReportView } from '../ReportView'

export default async function ReportPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<SearchParams> }) {
  const { kind } = await params
  if (!isReportKind(kind)) notFound()
  return <ReportView kind={kind} params={await searchParams} />
}
