'use client'

import { Printer } from 'lucide-react'

export function PrintReportButton({ className }: { className: string }) {
  return (
    <button className={className} type="button" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" /> طباعة
    </button>
  )
}
