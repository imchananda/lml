"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Droplets,
  Moon,
  ListChecks,
  Plus,
  Trash2,
  Loader2,
  Check,
  SkipForward,
  MinusCircle,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

function bkkToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())
}

export function HealthDailyTab({ onChanged }: { onChanged?: () => void }) {
  const [dateKey, setDateKey] = useState(bkkToday())
  const [checklist, setChecklist] = useState<any[]>([])
  const [waterData, setWaterData] = useState<any>(null)
  const [sleepData, setSleepData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // Quick inputs
  const [newCheckTitle, setNewCheckTitle] = useState("")
  const [newCheckTime, setNewCheckTime] = useState("")
  const [customWater, setCustomWater] = useState("")
  const [sleepMinutesInput, setSleepMinutesInput] = useState("")
  const [sleepIsNap, setSleepIsNap] = useState(false)
  const [sleepQuality, setSleepQuality] = useState("3")
  const [sleepiness, setSleepiness] = useState("3")
  const [sleepNote, setSleepNote] = useState("")

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [cRes, wRes, sRes] = await Promise.all([
        fetch(`/api/health/checklist?date=${dateKey}`),
        fetch(`/api/health/water?date=${dateKey}`),
        fetch(`/api/health/sleep?date=${dateKey}`),
      ])
      if (cRes.ok) {
        const d = await cRes.json()
        setChecklist(d.items || [])
      }
      if (wRes.ok) setWaterData(await wRes.json())
      if (sRes.ok) setSleepData(await sRes.json())
    } catch {
      toast.error("โหลดข้อมูลประจำวันไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [dateKey])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const notify = () => {
    loadAll()
    onChanged?.()
  }

  const updateCheckStatus = async (templateId: string, status: "PENDING" | "DONE" | "SKIPPED" | "NOT_NEEDED") => {
    setChecklist((prev) => prev.map((it) => (it.id === templateId ? { ...it, status } : it)))
    try {
      const res = await fetch("/api/health/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOG", templateId, dateKey, status }),
      })
      if (!res.ok) throw new Error()
      onChanged?.()
    } catch {
      toast.error("บันทึกสถานะไม่สำเร็จ")
      loadAll()
    }
  }

  const addChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCheckTitle.trim()) return
    try {
      const res = await fetch("/api/health/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newCheckTitle.trim(),
          scheduledTime: newCheckTime || null,
        }),
      })
      if (!res.ok) throw new Error()
      setNewCheckTitle("")
      setNewCheckTime("")
      toast.success("เพิ่มรายการ Checklist แล้ว")
      notify()
    } catch {
      toast.error("เพิ่มรายการไม่สำเร็จ")
    }
  }

  const deleteChecklistTemplate = async (id: string) => {
    if (!confirm("ต้องการลบรายการ Checklist นี้ออกจากแม่แบบประจำวันหรือไม่?")) return
    try {
      await fetch(`/api/health/checklist?id=${id}`, { method: "DELETE" })
      toast.success("ลบรายการแล้ว")
      notify()
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  const addWater = async (amountMl: number) => {
    if (!amountMl || amountMl <= 0) return
    try {
      const res = await fetch("/api/health/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountMl, dateKey }),
      })
      if (!res.ok) throw new Error()
      toast.success(`บันทึกดื่มน้ำ +${amountMl} ml`)
      setCustomWater("")
      notify()
    } catch {
      toast.error("บันทึกน้ำดื่มไม่สำเร็จ")
    }
  }

  const deleteWater = async (id: string) => {
    try {
      await fetch(`/api/health/water?id=${id}`, { method: "DELETE" })
      notify()
    } catch {}
  }

  const addSleep = async (e: React.FormEvent) => {
    e.preventDefault()
    const mins = Math.round(Number(sleepMinutesInput) * 60)
    if (!mins || mins <= 0) {
      toast.error("กรุณากรอกจำนวนชั่วโมงการนอน")
      return
    }
    try {
      const res = await fetch("/api/health/sleep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey,
          isNap: sleepIsNap,
          durationMinutes: mins,
          quality: Number(sleepQuality),
          daytimeSleepiness: Number(sleepiness),
          note: sleepNote.trim() || null,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("บันทึกการนอนแล้ว")
      setSleepMinutesInput("")
      setSleepNote("")
      notify()
    } catch {
      toast.error("บันทึกการนอนไม่สำเร็จ")
    }
  }

  const deleteSleep = async (id: string) => {
    try {
      await fetch(`/api/health/sleep?id=${id}`, { method: "DELETE" })
      notify()
    } catch {}
  }

  const waterTotal = waterData?.totalTodayMl || 0
  const waterGoal = waterData?.goalMl || 2000
  const waterLimit = waterData?.limitMl || null
  const waterPct = Math.min(100, Math.round((waterTotal / waterGoal) * 100))
  const doneCount = checklist.filter((i) => i.status === "DONE").length

  return (
    <div className="space-y-4">
      {/* Date selector (supports backdated edit) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 bg-card/90 px-4 py-2.5 shadow-sm">
        <span className="text-xs font-semibold text-muted-foreground">
          เลือกวันที่ (รองรับการแก้ไขย้อนหลัง)
        </span>
        <Input
          type="date"
          value={dateKey}
          onChange={(e) => setDateKey(e.target.value)}
          className="h-9 w-auto text-xs font-semibold"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* 1. Water Tracker */}
          <Card className="border-sky-500/25 bg-card/90 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Droplets className="h-5 w-5 text-sky-500" />
                ติดตามการดื่มน้ำ
              </CardTitle>
              <CardDescription className="text-xs">
                เป้าหมาย {waterGoal.toLocaleString()} ml/วัน
                {waterLimit ? ` · ข้อจำกัดแพทย์ไม่เกิน ${waterLimit.toLocaleString()} ml` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-xl border border-border/50 bg-muted/40 p-3">
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
                    {waterTotal.toLocaleString()} ml
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                    {waterPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-border/60">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      waterLimit && waterTotal > waterLimit ? "bg-rose-500" : "bg-sky-500"
                    )}
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[150, 250, 500].map((ml) => (
                  <Button
                    key={ml}
                    size="sm"
                    variant="outline"
                    className="min-h-[40px] border-sky-500/30 font-semibold text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
                    onClick={() => addWater(ml)}
                  >
                    + {ml} ml
                  </Button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  addWater(Number(customWater))
                }}
                className="flex gap-2"
              >
                <Input
                  type="number"
                  min="10"
                  placeholder="ระบุปริมาณเอง (ml)"
                  value={customWater}
                  onChange={(e) => setCustomWater(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" className="h-9 bg-sky-600 text-white hover:bg-sky-700">
                  เพิ่ม
                </Button>
              </form>

              {(waterData?.logs || []).length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                  {waterData.logs.map((w: any) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold tabular-nums text-foreground">
                        {w.amountMl} ml
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(w.loggedAt).toLocaleTimeString("th-TH", {
                            timeZone: "Asia/Bangkok",
                            hour: "2-digit",
                            minute: "2-digit",
                          })} น.
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteWater(w.id)}
                          className="text-muted-foreground hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Sleep Tracker */}
          <Card className="border-indigo-500/25 bg-card/90 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Moon className="h-5 w-5 text-indigo-500" />
                ติดตามการนอน
              </CardTitle>
              <CardDescription className="text-xs">
                รวมวันนี้ {((sleepData?.todayTotalMinutes || 0) / 60).toFixed(1)} ชม. · เป้า 7–8 ชม.
                {sleepData?.targetBedtime ? ` · เป้าเข้านอน ${sleepData.targetBedtime} น.` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={addSleep} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    step="0.001"
                    min="0.25"
                    max="18"
                    placeholder="จำนวนชั่วโมง (เช่น 6.5)"
                    value={sleepMinutesInput}
                    onChange={(e) => setSleepMinutesInput(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <select
                    value={sleepIsNap ? "nap" : "main"}
                    onChange={(e) => setSleepIsNap(e.target.value === "nap")}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="main">การนอนหลัก</option>
                    <option value="nap">งีบกลางวัน</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={sleepQuality}
                    onChange={(e) => setSleepQuality(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    {[1, 2, 3, 4, 5].map((q) => (
                      <option key={q} value={q}>
                        คุณภาพการนอน: {q}/5
                      </option>
                    ))}
                  </select>
                  <select
                    value={sleepiness}
                    onChange={(e) => setSleepiness(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    {[1, 2, 3, 4, 5].map((s) => (
                      <option key={s} value={s}>
                        ความง่วงกลางวัน: {s}/5
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-2">
                  <Input
                    placeholder="โน้ตเพิ่มเติม (เช่น ตื่นกลางดึก)"
                    value={sleepNote}
                    onChange={(e) => setSleepNote(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <Button type="submit" size="sm" className="h-9 shrink-0 bg-indigo-600 text-white hover:bg-indigo-700">
                    บันทึก
                  </Button>
                </div>
              </form>

              {(sleepData?.logs || []).slice(0, 6).length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                  {sleepData.logs.slice(0, 6).map((sl: any) => (
                    <div
                      key={sl.id}
                      className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">
                          {sl.dateKey} · {sl.isNap ? "งีบ" : "นอนหลัก"} ({(sl.durationMinutes / 60).toFixed(1)} ชม.)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          คุณภาพ {sl.quality || "-"}/5 · ง่วง {sl.daytimeSleepiness || "-"}/5
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSleep(sl.id)}
                        className="text-muted-foreground hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Daily Health Checklist */}
          <Card className="border-amber-500/25 bg-card/90 shadow-sm lg:col-span-2">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base font-bold">
                    <ListChecks className="h-5 w-5 text-amber-500" />
                    Daily Health Checklist
                  </CardTitle>
                  <CardDescription className="text-xs">
                    ปรับแต่งรายการและเวลาได้ รองรับสถานะ สำเร็จ / ข้าม / ไม่จำเป็น
                  </CardDescription>
                </div>
                <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300">
                  สำเร็จ {doneCount} / {checklist.length}
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              <form onSubmit={addChecklistItem} className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_auto]">
                <Input
                  type="time"
                  value={newCheckTime}
                  onChange={(e) => setNewCheckTime(e.target.value)}
                  className="h-9 text-xs"
                />
                <Input
                  placeholder="เพิ่มรายการใหม่ใน Daily Checklist..."
                  value={newCheckTitle}
                  onChange={(e) => setNewCheckTitle(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" className="h-9 bg-amber-600 text-white hover:bg-amber-700">
                  <Plus className="mr-1 h-4 w-4" /> เพิ่ม
                </Button>
              </form>

              {checklist.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/70 py-8 text-center text-xs text-muted-foreground">
                  ยังไม่มีรายการ Checklist (กด “สร้างรายการตั้งต้น” ในหน้าภาพรวม หรือเพิ่มรายการด้านบน)
                </p>
              ) : (
                <div className="space-y-2">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition",
                        item.status === "DONE"
                          ? "border-emerald-500/30 bg-emerald-500/5"
                          : item.status === "SKIPPED"
                          ? "border-amber-500/25 bg-amber-500/5"
                          : item.status === "NOT_NEEDED"
                          ? "border-border/40 bg-muted/40 opacity-75"
                          : "border-border/60 bg-background/80"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {item.scheduledTime && (
                          <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                            {item.scheduledTime}
                          </span>
                        )}
                        <span
                          className={cn(
                            "font-semibold text-foreground",
                            item.status === "DONE" && "line-through opacity-75"
                          )}
                        >
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateCheckStatus(item.id, item.status === "DONE" ? "PENDING" : "DONE")
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition",
                            item.status === "DONE"
                              ? "bg-emerald-600 text-white"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Check className="h-3.5 w-3.5" /> สำเร็จ
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCheckStatus(item.id, item.status === "SKIPPED" ? "PENDING" : "SKIPPED")
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition",
                            item.status === "SKIPPED"
                              ? "bg-amber-500 text-white"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <SkipForward className="h-3.5 w-3.5" /> ข้าม
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCheckStatus(
                              item.id,
                              item.status === "NOT_NEEDED" ? "PENDING" : "NOT_NEEDED"
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition",
                            item.status === "NOT_NEEDED"
                              ? "bg-foreground text-background"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <MinusCircle className="h-3.5 w-3.5" /> ไม่จำเป็น
                        </button>
                        <button
                          type="button"
                          aria-label="ลบแม่แบบ"
                          onClick={() => deleteChecklistTemplate(item.id)}
                          className="ml-0.5 rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
