"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Clock,
  Check,
  SkipForward,
  MinusCircle,
  Loader2,
  Briefcase,
  Sun,
  ChevronRight,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

function bkkToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())
}

export function HealthTimelineCard({
  onChanged,
  onSetupStarter,
  settingUp,
}: {
  onChanged?: () => void
  onSetupStarter?: () => void | Promise<void>
  settingUp?: boolean
}) {
  const [dateKey] = useState(bkkToday())
  const [dayMode, setDayMode] = useState<"WORKDAY" | "HOLIDAY">("WORKDAY")
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [hideDone, setHideDone] = useState(false)
  const [newTime, setNewTime] = useState("")
  const [newTitle, setNewTitle] = useState("")

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    try {
      const res = await fetch("/api/health/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          scheduledTime: newTime || null,
          dayType: dayMode,
        }),
      })
      if (!res.ok) throw new Error()
      setNewTitle("")
      setNewTime("")
      toast.success("เพิ่มรายการแล้ว")
      loadTimeline()
      onChanged?.()
    } catch {
      toast.error("เพิ่มรายการไม่สำเร็จ")
    }
  }

  const deleteItem = async (id: string) => {
    if (!confirm("ต้องการลบรายการนี้ออกจากไทม์ไลน์ประจำวันหรือไม่?")) return
    try {
      const res = await fetch(`/api/health/checklist?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการแล้ว")
      loadTimeline()
      onChanged?.()
    } catch {
      toast.error("ลบรายการไม่สำเร็จ")
    }
  }

  const loadTimeline = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/health/checklist?date=${dateKey}`, { cache: "no-store" })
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
              ไทม์ไลน์สุขภาพวันนี้
            </CardTitle>
            <CardDescription className="text-xs">
              สำเร็จ {doneCount} / {applicable.length} ข้อ ({pct}%)
            </CardDescription>
          </div>

          <div className="flex items-center gap-1.5">
            {doneCount > 0 && (
              <button
                type="button"
                onClick={() => setHideDone((v) => !v)}
                className={cn(
                  "rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition",
                  hideDone
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border/50 bg-muted/60 text-muted-foreground hover:text-foreground"
                )}
              >
                {hideDone ? "แสดงที่เสร็จแล้ว" : `ซ่อนเสร็จแล้ว (${doneCount})`}
              </button>
            )}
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
              <p className="text-[10px] font-bold tracking-wide text-amber-700 dark:text-amber-300">
                กิจกรรมถัดไป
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
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/70 px-4 py-6 text-center">
            <p className="text-xs text-muted-foreground">
              ยังไม่มี Timeline — กดปุ่มด้านล่างเพื่อสร้าง 21 ช่วงเวลา (05:15–22:00), Checklist และแผนยาตั้งต้น
            </p>
            {onSetupStarter && (
              <button
                type="button"
                disabled={settingUp}
                onClick={async () => {
                  await onSetupStarter()
                  loadTimeline()
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
              >
                {settingUp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                สร้างรายการตั้งต้น
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {[...visible]
              .filter((it) => !(hideDone && it.status === "DONE"))
              .sort((a, b) => {
                const rank = (s: string) => (s === "DONE" ? 2 : s === "NOT_NEEDED" || s === "SKIPPED" ? 1 : 0)
                return rank(a.status) - rank(b.status)
              })
              .map((it) => {
                const isNext = nextTask?.id === it.id
                return (
                  <div
                    key={it.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border px-3 py-2 text-xs transition sm:flex-row sm:items-center sm:justify-between",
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
                          "min-w-0 flex-1 font-medium text-foreground",
                          it.status === "DONE" && "opacity-65"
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

                    <div className="flex shrink-0 items-center justify-end gap-1">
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
                      <button
                        type="button"
                        aria-label="ลบรายการ"
                        onClick={() => deleteItem(it.id)}
                        className="rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
          </div>
        )}

        {/* Quick add new timeline/checklist item */}
        <form onSubmit={addItem} className="grid grid-cols-[100px_1fr_auto] gap-1.5 border-t border-border/50 pt-3">
          <Input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            className="h-9 bg-background px-2 text-xs"
          />
          <Input
            placeholder="เพิ่มรายการใหม่..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="h-9 bg-background text-xs"
          />
          <Button type="submit" size="sm" className="h-9 bg-amber-600 px-3 text-xs text-white hover:bg-amber-700">
            <Plus className="mr-0.5 h-3.5 w-3.5" /> เพิ่ม
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
