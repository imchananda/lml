"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dumbbell, Play, Pause, RotateCcw, Check, Loader2, Save, Timer } from "lucide-react"
import { toast } from "sonner"
import { WEEKLY_WORKOUT_SCHEDULE } from "@/lib/health-os-defaults"
import { cn } from "@/lib/utils"

export function HealthWorkoutProgramsPanel({ onChanged }: { onChanged?: () => void }) {
  const [programs, setPrograms] = useState<any[]>([])
  const [selectedCode, setSelectedCode] = useState<string>("A")
  const [loading, setLoading] = useState(true)
  const [checkedEx, setCheckedEx] = useState<Record<string, boolean>>({})

  // Timer & Rest Timer
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [restLeft, setRestLeft] = useState(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const restRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Session feedback
  const [painBefore, setPainBefore] = useState("0")
  const [painAfter, setPainAfter] = useState("0")
  const [effortLevel, setEffortLevel] = useState("3")
  const [recoveryStatus, setRecoveryStatus] = useState<"GOOD" | "TIRED" | "SKIPPED">("GOOD")
  const [saving, setSaving] = useState(false)

  const loadPrograms = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/workout-programs")
      if (res.ok) {
        const d = await res.json()
        setPrograms(d.programs || [])
      }
    } catch {
      toast.error("โหลดโปรแกรมออกกำลังกายไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPrograms()
  }, [loadPrograms])

  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current)
      return
    }
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [running])

  useEffect(() => {
    if (restLeft <= 0) {
      if (restRef.current) clearInterval(restRef.current)
      return
    }
    restRef.current = setInterval(() => {
      setRestLeft((r) => {
        if (r <= 1) {
          toast.info("ครบเวลาพักแล้ว เริ่มเซ็ตถัดไปได้!")
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => {
      if (restRef.current) clearInterval(restRef.current)
    }
  }, [restLeft])

  const activeProg = programs.find((p) => p.code === selectedCode) || programs[0] || null
  const todayDow = new Date().getDay()
  const todayPlan = WEEKLY_WORKOUT_SCHEDULE[todayDow]

  const saveSession = async () => {
    if (!activeProg) return
    const mins = Math.max(1, Math.round(seconds / 60) || activeProg.estMinutes || 15)
    setSaving(true)
    try {
      const res = await fetch("/api/health/workout-programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId: activeProg.id,
          name: activeProg.name,
          workoutType: activeProg.code === "B" ? "CARDIO" : activeProg.code === "C" ? "FLEXIBILITY" : "STRENGTH",
          durationMinutes: mins,
          painBefore: Number(painBefore),
          painAfter: Number(painAfter),
          effortLevel: Number(effortLevel),
          recoveryStatus,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(`บันทึกการฝึก ${activeProg.name} (${mins} นาที) แล้ว`)
      setRunning(false)
      setSeconds(0)
      setCheckedEx({})
      onChanged?.()
    } catch {
      toast.error("บันทึกการฝึกไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0")
  const ss = String(seconds % 60).padStart(2, "0")

  return (
    <Card className="border-emerald-500/25 bg-card/90 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Dumbbell className="h-5 w-5 text-emerald-500" />
              Home Workout Programs (A / B / C)
            </CardTitle>
            <CardDescription className="text-xs">
              ตารางแนะนำวันนี้: <strong>{todayPlan?.label}</strong> · ลดความหนักหรือพักได้ทันทีหากมีอาการผิดปกติ
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            {["A", "B", "C"].map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setSelectedCode(code)
                  setCheckedEx({})
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition",
                  selectedCode === code ? "bg-emerald-600 text-white shadow-sm" : "bg-muted text-muted-foreground"
                )}
              >
                Program {code}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-emerald-500" /></div>
        ) : !activeProg ? (
          <p className="rounded-xl border border-dashed border-border/70 py-8 text-center text-xs text-muted-foreground">
            ยังไม่มีโปรแกรม — กด “สร้างรายการตั้งต้น” ในแท็บภาพรวมเพื่อสร้าง Program A / B / C
          </p>
        ) : (
          <>
            {/* Workout Timer & Rest Timer */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/50 bg-muted/40 p-3.5">
              <div>
                <p className="text-xs font-semibold text-foreground">{activeProg.name}</p>
                <p className="text-3xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                  {mm}:{ss}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  className={cn("h-9 text-white", running ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700")}
                  onClick={() => setRunning((r) => !r)}
                >
                  {running ? <><Pause className="mr-1 h-4 w-4" /> พัก</> : <><Play className="mr-1 h-4 w-4" /> เริ่ม</>}
                </Button>
                <Button size="sm" variant="outline" className="h-9" onClick={() => { setRunning(false); setSeconds(0) }}>
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => setRestLeft(45)}>
                  <Timer className="mr-1 h-3.5 w-3.5" /> {restLeft > 0 ? `พัก ${restLeft}s` : "พัก 45s"}
                </Button>
                <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => setRestLeft(60)}>
                  พัก 60s
                </Button>
              </div>
            </div>

            {/* Exercise Checklist */}
            <div className="space-y-2">
              {(activeProg.exercises || []).map((ex: any) => {
                const done = Boolean(checkedEx[ex.id])
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setCheckedEx((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                    className={cn(
                      "flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left text-xs transition",
                      done ? "border-emerald-500/35 bg-emerald-500/5" : "border-border/60 bg-background/80"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                          done ? "border-emerald-500 bg-emerald-500 text-white" : "border-border"
                        )}
                      >
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                      <div>
                        <p className={cn("font-semibold text-foreground", done && "line-through opacity-75")}>
                          {ex.name}
                        </p>
                        {ex.instructions && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{ex.instructions}</p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                      {ex.sets ? `${ex.sets}×${ex.reps}` : `${ex.durationSec}s`}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Pain Before / After & Effort */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-[11px]">ปวดก่อนฝึก (0–10)</Label>
                <Input type="number" min="0" max="10" value={painBefore} onChange={(e) => setPainBefore(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">ปวดหลังฝึก (0–10)</Label>
                <Input type="number" min="0" max="10" value={painAfter} onChange={(e) => setPainAfter(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">ความเหนื่อย (1–5)</Label>
                <select value={effortLevel} onChange={(e) => setEffortLevel(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs">
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}/5</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">สภาพร่างกาย</Label>
                <select value={recoveryStatus} onChange={(e) => setRecoveryStatus(e.target.value as any)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs">
                  <option value="GOOD">พร้อมดี</option>
                  <option value="TIRED">ล้า/ลดความหนัก</option>
                  <option value="SKIPPED">พักฟื้นวันนี้</option>
                </select>
              </div>
            </div>

            <Button disabled={saving} onClick={saveSession} className="h-10 w-full bg-emerald-600 text-white hover:bg-emerald-700">
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              บันทึกผลการฝึกวันนี้
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
