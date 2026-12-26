"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Clock,
  Check,
  SkipForward,
  MinusCircle,
  Loader2,
  Briefcase,
  Sun,
  ChevronRight,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

function bkkToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())
}

export function HealthTimelineCard({ onChanged }: { onChanged?: () => void }) {
  const [dateKey] = useState(bkkToday())
  const [dayMode, setDayMode] = useState<"WORKDAY" | "HOLIDAY">("WORKDAY")
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const loadTimeline = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/health/checklist?date=${dateKey}`)
      if (res.ok) {
        const d = await res.json()
        setItems(d.items || [])
      }
    } catch {
      toast.error("โหลด Daily Timeline ไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [dateKey])

  useEffect(() => {
    loadTimeline()
  }, [loadTimeline])

  const setStatus = async (templateId: string, status: "PENDING" | "DONE" | "SKIPPED" | "NOT_NEEDED") => {
    setItems((prev) => prev.map((it) => (it.id === templateId ? { ...it, status } : it)))
    try {
      const res = await fetch("/api/health/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOG", templateId, dateKey, status }),
      })
      if (!res.ok) throw new Error()
      onChanged?.()
    } catch {
      toast.error("อัปเดตสถานะไม่สำเร็จ")
      loadTimeline()
    }
  }

  // Filter by workday / holiday
  const visible = items.filter(
    (it) => !it.dayType || it.dayType === "ALL" || it.dayType === dayMode
  )
  // Exclude NOT_NEEDED / NOT_APPLICABLE from denominator
  const applicable = visible.filter((it) => it.status !== "NOT_NEEDED" && it.status !== "NOT_APPLICABLE")
  const doneCount = applicable.filter((it) => it.status === "DONE").length
  const pct = applicable.length > 0 ? Math.round((doneCount / applicable.length) * 100) : 0
  const nextTask = visible.find((it) => it.status === "PENDING") || null

  return (
    <Card className="border-border/60 bg-card/90 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Clock className="h-5 w-5 text-amber-500" />
              Today Health Timeline
            </CardTitle>
            <CardDescription className="text-xs">
              สำเร็จ {doneCount} / {applicable.length} ข้อ ({pct}%) · ไม่นับรายการ “ไม่จำเป็น” ในตัวหาร
            </CardDescription>
          </div>

          <div className="flex gap-1 rounded-xl border border-border/50 bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => setDayMode("WORKDAY")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                dayMode === "WORKDAY" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              <Briefcase className="h-3.5 w-3.5" /> วันทำงาน
            </button>
            <button
              type="button"
              onClick={() => setDayMode("HOLIDAY")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                dayMode === "HOLIDAY" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              <Sun className="h-3.5 w-3.5" /> วันหยุด
            </button>
          </div>
        </div>

        {/* Completion Progress Bar */}
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-amber-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Highlight Next Task */}
        {nextTask && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                กิจกรรมถัดไป (Next Task)
              </p>
              <p className="mt-0.5 text-sm font-bold text-foreground">
                {nextTask.scheduledTime ? `${nextTask.scheduledTime} ` : ""}
                {nextTask.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStatus(nextTask.id, "DONE")}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Check className="h-4 w-4" /> ทำเสร็จแล้ว
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 py-6 text-center text-xs text-muted-foreground">
            ยังไม่มี Timeline — กด “สร้างรายการตั้งต้น” ในแท็บภาพรวมเพื่อสร้าง 21 ช่วงเวลา (05:15–22:00)
          </p>
        ) : (
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {visible.map((it) => {
              const isNext = nextTask?.id === it.id
              return (
                <div
                  key={it.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition",
                    it.status === "DONE"
                      ? "border-emerald-500/25 bg-emerald-500/5"
                      : it.status === "SKIPPED"
                      ? "border-amber-500/25 bg-amber-500/5"
                      : it.status === "NOT_NEEDED"
                      ? "border-border/40 bg-muted/40 opacity-65"
                      : isNext
                      ? "border-amber-500/45 bg-amber-500/[0.06]"
                      : "border-border/50 bg-background/80"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
                      {it.scheduledTime || "—"}
                      {it.endTime ? `–${it.endTime}` : ""}
                    </span>
                    <span
                      className={cn(
                        "font-medium text-foreground",
                        it.status === "DONE" && "line-through opacity-70"
                      )}
                    >
                      {it.title}
                    </span>
                    {it.isConditional && (
                      <span className="shrink-0 rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-600 dark:text-sky-400">
                        ตามเงื่อนไข
                      </span>
                    )}
                    {isNext && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStatus(it.id, it.status === "DONE" ? "PENDING" : "DONE")}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[10px] font-semibold transition",
                        it.status === "DONE" ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Check className="inline h-3 w-3 mr-0.5" /> เสร็จ
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(it.id, it.status === "SKIPPED" ? "PENDING" : "SKIPPED")}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[10px] font-semibold transition",
                        it.status === "SKIPPED" ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <SkipForward className="inline h-3 w-3 mr-0.5" /> ข้าม
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(it.id, it.status === "NOT_NEEDED" ? "PENDING" : "NOT_NEEDED")}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[10px] font-semibold transition",
                        it.status === "NOT_NEEDED" ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <MinusCircle className="inline h-3 w-3 mr-0.5" /> ไม่ใช้
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
