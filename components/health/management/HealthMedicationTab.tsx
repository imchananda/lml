"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Pill, Plus, Check, Loader2, Trash2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

function bkkToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())
}

export function HealthMedicationTab({ onChanged }: { onChanged?: () => void }) {
  const [dateKey, setDateKey] = useState(bkkToday())
  const [meds, setMeds] = useState<any[]>([])
  const [todayLogs, setTodayLogs] = useState<any[]>([])
  const [recentLogs, setRecentLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  // Add med form
  const [name, setName] = useState("")
  const [dosage, setDosage] = useState("")
  const [unit, setUnit] = useState("mg")
  const [scheduleType, setScheduleType] = useState<"SCHEDULED" | "PRN">("SCHEDULED")
  const [instructions, setInstructions] = useState("")
  const [precautionNote, setPrecautionNote] = useState("")

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/health/medications?date=${dateKey}`, { cache: "no-store" })
      if (res.ok) {
        const d = await res.json()
        setMeds(d.medications || [])
        setTodayLogs(d.todayLogs || [])
        setRecentLogs(d.recentLogs || [])
      }
    } catch {
      toast.error("โหลดข้อมูลยาไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [dateKey])

  useEffect(() => {
    loadData()
  }, [loadData])

  const logDose = async (medicationId: string, scheduledKey: string, status: "TAKEN" | "SKIPPED") => {
    try {
      const res = await fetch("/api/health/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOG", medicationId, dateKey, scheduledKey, status }),
      })
      if (!res.ok) throw new Error()
      toast.success(status === "TAKEN" ? "บันทึกการกินยาแล้ว" : "บันทึกข้ามมื้อยาแล้ว")
      loadData()
      onChanged?.()
    } catch {
      toast.error("บันทึกไม่สำเร็จ")
    }
  }

  const addMed = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/health/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          dosage: Number(dosage),
          unit: unit.trim(),
          scheduleType,
          instructions: instructions.trim() || null,
          precautionNote: precautionNote.trim() || null,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("เพิ่มแผนการใช้ยาแล้ว")
      setName("")
      setDosage("")
      setInstructions("")
      setPrecautionNote("")
      setShowAdd(false)
      loadData()
      onChanged?.()
    } catch {
      toast.error("เพิ่มรายการยาไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (med: any) => {
    try {
      const res = await fetch("/api/health/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: med.id,
          name: med.name,
          dosage: med.dosage,
          unit: med.unit,
          scheduleType: med.scheduleType,
          isActive: !med.isActive,
        }),
      })
      if (!res.ok) throw new Error()
      loadData()
      onChanged?.()
    } catch {}
  }

  const mucilinSafeAfter = useMemo(() => {
    if (dateKey !== bkkToday()) return null
    const medNameById = new Map(meds.map((m) => [m.id, String(m.name || "")]))
    let latestMs = 0
    for (const log of todayLogs) {
      if (log.status !== "TAKEN" || !log.takenAt) continue
      const medName = medNameById.get(log.medicationId) || ""
      if (/mucilin/i.test(medName)) continue
      const t = new Date(log.takenAt).getTime()
      if (!Number.isNaN(t) && t > latestMs) latestMs = t
    }
    if (!latestMs) return null
    const safeMs = latestMs + 2 * 60 * 60 * 1000
    const remainMin = Math.ceil((safeMs - nowMs) / 60_000)
    if (remainMin <= 0) return null
    const timeLabel = new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(safeMs))
    return { timeLabel, remainMin }
  }, [dateKey, meds, todayLogs, nowMs])

  return (
    <div className="space-y-4">
      {/* Safety precaution banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div className="space-y-1.5">
          <p>
            <strong>ข้อควรระวัง:</strong> หากใช้ <strong>Mucilin SF</strong> ควรเว้นห่างจากยาอื่นอย่างน้อย <strong>2 ชั่วโมง</strong> (หรือตามคำแนะนำเภสัชกร) — ระบบนี้ไม่ปรับขนาดยาหรือแนะนำยาใหม่โดยอัตโนมัติ
          </p>
          {mucilinSafeAfter && (
            <div className="inline-flex items-center rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-200">
              กิน Mucilin SF ได้หลังเวลา {mucilinSafeAfter.timeLabel} น. (อีก {mucilinSafeAfter.remainMin} นาที)
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input
          type="date"
          value={dateKey}
          onChange={(e) => setDateKey(e.target.value)}
          className="h-9 w-auto text-xs font-semibold"
        />
        <Button size="sm" onClick={() => setShowAdd((s) => !s)} className="h-9 bg-emerald-600 text-white hover:bg-emerald-700">
          <Plus className="mr-1 h-4 w-4" /> เพิ่มแผนการใช้ยา
        </Button>
      </div>

      {showAdd && (
        <Card className="border-emerald-500/30 bg-card/90 shadow-sm">
          <CardContent className="p-4">
            <form onSubmit={addMed} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <Label className="text-xs">ชื่อยา *</Label>
                  <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น Daflon" className="h-9 text-xs" />
                </div>
                <div>
                  <Label className="text-xs">ขนาด *</Label>
                  <Input required type="number" step="0.001" value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="1000" className="h-9 text-xs" />
                </div>
                <div>
                  <Label className="text-xs">หน่วย *</Label>
                  <Input required value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="mg / ml / ซอง" className="h-9 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  value={scheduleType}
                  onChange={(e) => setScheduleType(e.target.value as "SCHEDULED" | "PRN")}
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="SCHEDULED">ยาประจำตามเวลา</option>
                  <option value="PRN">ยาตามอาการ (PRN)</option>
                </select>
                <Input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="วิธีใช้ เช่น เช้าและเย็น" className="h-9 text-xs" />
              </div>
              <Input value={precautionNote} onChange={(e) => setPrecautionNote(e.target.value)} placeholder="คำเตือน/ข้อควรระวัง (เช่น เว้นห่างยาอื่น 2 ชม.)" className="h-9 text-xs" />
              <Button type="submit" size="sm" disabled={saving} className="bg-emerald-600 text-white hover:bg-emerald-700">
                {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                บันทึกแผนยา
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-emerald-500" /></div>
      ) : meds.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/70 py-10 text-center text-xs text-muted-foreground">
          ยังไม่มีรายการยา (กด “สร้างรายการตั้งต้น” ในแท็บภาพรวม หรือกด “เพิ่มแผนการใช้ยา” ด้านบน)
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {meds.map((med) => {
            const medTodayLogs = todayLogs.filter((l) => l.medicationId === med.id && l.status === "TAKEN")
            return (
              <Card
                key={med.id}
                className={cn(
                  "border-border/60 bg-card/90 shadow-sm",
                  !med.isActive && "opacity-60"
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base font-bold">
                        <Pill className="h-4 w-4 text-emerald-500" />
                        {med.name} {med.dosage} {med.unit}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {med.scheduleType === "SCHEDULED" ? "ยาประจำ" : "ยาตามอาการ"}
                        {med.instructions ? ` · ${med.instructions}` : ""}
                      </CardDescription>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleActive(med)}
                      className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                    >
                      {med.isActive ? "กำลังใช้" : "ปิดแผน"}
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {med.precautionNote && (
                    <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                      {med.precautionNote}
                    </p>
                  )}

                  {med.isActive && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700" onClick={() => logDose(med.id, "บันทึกแล้ว", "TAKEN")}>
                        <Check className="mr-1 h-3.5 w-3.5" /> กินยาแล้ว
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => logDose(med.id, "ข้าม", "SKIPPED")}>
                        ข้ามมื้อนี้
                      </Button>
                      {medTodayLogs.length > 0 && (
                        <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          วันนี้กินแล้ว {medTodayLogs.length} ครั้ง
                        </span>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {recentLogs.length > 0 && (
        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">ประวัติการกินยาล่าสุด</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {recentLogs.slice(0, 10).map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-1.5 text-xs">
                <span>
                  <strong>{l.medication?.name}</strong> {l.medication?.dosage}{l.medication?.unit} · {l.dateKey}
                </span>
                <div className="flex items-center gap-2">
                  <span className={l.status === "TAKEN" ? "font-semibold text-emerald-600" : "text-amber-600"}>
                    {l.status === "TAKEN" ? "กินแล้ว" : "ข้าม"}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/health/medications?kind=log&id=${l.id}`, { method: "DELETE" })
                      loadData()
                    }}
                    className="text-muted-foreground hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
