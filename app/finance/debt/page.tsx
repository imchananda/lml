"use client"

import Link from "next/link"
import { ArrowLeft, Landmark } from "lucide-react"
import { DebtTrackerCard } from "@/components/finance/DebtTrackerCard"

export default function DebtPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-in fade-in duration-300">
      <div className="flex flex-col gap-2">
        <Link
          href="/finance"
          className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับหน้าภาพรวมการเงิน
        </Link>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          <Landmark className="h-7 w-7 text-rose-500" />
          ติดตามหนี้สิน
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          จัดการยอดหนี้คงเหลือ บันทึกการผ่อนชำระ และดูประวัติการจ่ายย้อนหลัง
        </p>
      </div>

      <DebtTrackerCard />
    </div>
  )
}
