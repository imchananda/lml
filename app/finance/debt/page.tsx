"use client"

import { Landmark } from "lucide-react"
import { DebtTrackerCard } from "@/components/finance/DebtTrackerCard"

export default function DebtPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 animate-in fade-in duration-300 pb-20">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <Landmark className="h-5 w-5 shrink-0 text-rose-500 sm:h-6 sm:w-6" />
            <span className="truncate">หนี้สิน</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            จัดการยอดหนี้คงเหลือ บันทึกการผ่อนชำระ และจำลองการโปะหนี้
          </p>
        </div>
      </div>

      <DebtTrackerCard />
    </div>
  )
}
