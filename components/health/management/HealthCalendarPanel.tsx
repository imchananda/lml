"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

export function HealthCalendarPanel() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const loadCal = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/health/calendar?year=${year}&month=${month}`)
      if (res.ok) setData(await res.json())
    } catch {}
    setLoading(false)
  }, [year, month])

  useEffect(() => {
    loadCal()
  }, [loadCal])

  const shift = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth() + 1)
  }

  const daysInMonth = data?.daysInMonth || 30
  const daysMap = data?.days || {}

  return (
    <Card className="border-border/60 bg-card/90 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <CalendarDays className="h-5 w-5 text-sky-500" />
              ปฏิทินสุขภาพรายเดือน
            </CardTitle>
            <CardDescription className="text-xs">
              แสดงสรุปการขับถ่าย เลือดออก กรดไหลย้อน ปวดหลัง ออกกำลังกาย และกินยา (จุดสี = มีบันทึก)
            </CardDescription>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/40 px-1 py-0.5">
            <button type="button" onClick={() => shift(-1)} className="rounded-lg p-1.5 hover:bg-background">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-bold">
              {THAI_MONTHS[month - 1]} {year + 543}
            </span>
            <button type="button" onClick={() => shift(1)} className="rounded-lg p-1.5 hover:bg-background">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-sky-500" /></div>
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1
              const k = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
              const info = daysMap[k]
              return (
                <div
                  key={k}
                  className={cn(
                    "flex min-h-[54px] flex-col justify-between rounded-xl border p-1.5 text-[10px]",
                    info?.bleeding
                      ? "border-rose-500/45 bg-rose-500/10"
                      : info?.hasAnyLog
                      ? "border-emerald-500/25 bg-emerald-500/[0.04]"
                      : "border-border/40 bg-muted/20"
                  )}
                >
                  <span className="font-bold tabular-nums text-foreground">{day}</span>
                  {info?.hasAnyLog && (
                    <div className="flex flex-wrap gap-0.5">
                      {info.bm && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="ขับถ่าย" />}
                      {info.bleeding && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" title="เลือดออก" />}
                      {info.gerd && <span className="h-1.5 w-1.5 rounded-full bg-orange-500" title="กรดไหลย้อน" />}
                      {info.backPain && <span className="h-1.5 w-1.5 rounded-full bg-purple-500" title="ปวดหลัง/สะโพก" />}
                      {info.workout && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="ออกกำลังกาย" />}
                      {info.medTaken > 0 && <span className="h-1.5 w-1.5 rounded-full bg-sky-500" title="กินยา" />}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> ขับถ่าย</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> เลือดออก</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-500" /> กรดไหลย้อน</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-purple-500" /> ปวดหลัง/สะโพก</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> ออกกำลังกาย</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-500" /> กินยา</span>
        </div>
      </CardContent>
    </Card>
  )
}
