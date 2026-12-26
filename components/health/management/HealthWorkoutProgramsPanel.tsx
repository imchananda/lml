"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dumbbell, Play, Pause, RotateCcw, Check, Loader2, Save, Timer, Image as ImageIcon, ExternalLink, PlayCircle, Pencil, Plus, Trash2, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { WEEKLY_WORKOUT_SCHEDULE } from "@/lib/health-os-defaults"
import { getWorkoutGuide } from "@/lib/workout-guides"
import { cn } from "@/lib/utils"

const PROGRAM_THEME: Record<string, {
  border: string
  pill: string
  timer: string
  startBtn: string
  badge: string
  saveBtn: string
  recBtn: string
}> = {
  A: {
    border: "border-orange-500/30",
    pill: "bg-orange-500 text-white shadow-sm",
    timer: "text-orange-600 dark:text-orange-400",
    startBtn: "bg-orange-500 hover:bg-orange-600",
    badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30",
    saveBtn: "bg-orange-600 hover:bg-orange-700",
    recBtn: "border-orange-500/35 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 dark:text-orange-300",
  },
  B: {
    border: "border-sky-500/30",
    pill: "bg-sky-600 text-white shadow-sm",
    timer: "text-sky-600 dark:text-sky-400",
    startBtn: "bg-sky-600 hover:bg-sky-700",
    badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
    saveBtn: "bg-sky-600 hover:bg-sky-700",
    recBtn: "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
  },
  C: {
    border: "border-emerald-500/30",
    pill: "bg-emerald-600 text-white shadow-sm",
    timer: "text-emerald-600 dark:text-emerald-400",
    startBtn: "bg-emerald-600 hover:bg-emerald-700",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    saveBtn: "bg-emerald-600 hover:bg-emerald-700",
    recBtn: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300",
  },
}

export function HealthWorkoutProgramsPanel({ onChanged }: { onChanged?: () => void }) {
  const [programs, setPrograms] = useState<any[]>([])
  const [selectedCode, setSelectedCode] = useState<string>("A")
  const [loading, setLoading] = useState(true)
  const [checkedEx, setCheckedEx] = useState<Record<string, boolean>>({})
  const [previewEx, setPreviewEx] = useState<any | null>(null)
  const [applyingRec, setApplyingRec] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [editSaving, setEditSaving] = useState(false)
  const [editName, setEditName] = useState("")
  const [editDesc, setEditDesc] = useState("")
  const [editMins, setEditMins] = useState("20")
  const [editExercises, setEditExercises] = useState<Array<{
    name: string
    sets: string
    reps: string
    durationSec: string
    restSec: string
    instructions: string
  }>>([])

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
      const res = await fetch("/api/health/workout-programs", { cache: "no-store" })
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

  const openEditDialog = () => {
    if (!activeProg) return
    setEditName(activeProg.name || "")
    setEditDesc(activeProg.description || "")
    setEditMins(String(activeProg.estMinutes || 20))
    setEditExercises(
      (activeProg.exercises || []).map((ex: any) => ({
        name: ex.name || "",
        sets: ex.sets != null ? String(ex.sets) : "",
        reps: ex.reps || "",
        durationSec: ex.durationSec != null ? String(ex.durationSec) : "",
        restSec: ex.restSec != null ? String(ex.restSec) : "45",
        instructions: ex.instructions || "",
      }))
    )
    setOpenEdit(true)
  }

  const saveEditedProgram = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeProg) return
    const validEx = editExercises
      .filter((x) => x.name.trim().length > 0)
      .map((x) => ({
        name: x.name.trim(),
        sets: x.sets ? Number(x.sets) : null,
        reps: x.reps.trim() || null,
        durationSec: x.durationSec ? Number(x.durationSec) : null,
        restSec: x.restSec ? Number(x.restSec) : null,
        instructions: x.instructions.trim() || null,
      }))
    setEditSaving(true)
    try {
      const res = await fetch("/api/health/workout-programs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_PROGRAM",
          programId: activeProg.id,
          name: editName.trim(),
          description: editDesc.trim() || null,
          estMinutes: Number(editMins) || 20,
          exercises: validEx,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("บันทึกการแก้ไขโปรแกรมแล้ว")
      setOpenEdit(false)
      loadPrograms()
    } catch {
      toast.error("บันทึกการแก้ไขไม่สำเร็จ")
    } finally {
      setEditSaving(false)
    }
  }

  const applyRecommendedPrograms = async () => {
    if (!confirm("อัปเดต Program A / B / C เป็นชุดแนะนำใหม่ (ลดน้ำหนัก + ลดปวดหลัง + คลายสลักเพชรจม) ใช่หรือไม่?")) return
    setApplyingRec(true)
    try {
      const res = await fetch("/api/health/workout-programs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPLY_RECOMMENDED" }),
      })
      if (!res.ok) throw new Error()
      const d = await res.json()
      setPrograms(d.programs || [])
      setCheckedEx({})
      toast.success("อัปเดตเป็นโปรแกรมแนะนำเรียบร้อยแล้ว!")
    } catch {
      toast.error("อัปเดตโปรแกรมไม่สำเร็จ")
    } finally {
      setApplyingRec(false)
    }
  }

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
  const theme = PROGRAM_THEME[activeProg?.code || selectedCode] || PROGRAM_THEME.A

  return (
    <Card className={cn("bg-card/90 shadow-sm", theme.border)}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Dumbbell className={cn("h-5 w-5", theme.timer)} />
              Home Workout Programs (A / B / C)
            </CardTitle>
            <CardDescription className="text-xs">
              ตารางแนะนำวันนี้: <strong>{todayPlan?.label}</strong> · ลดความหนักหรือพักได้ทันทีหากมีอาการผิดปกติ
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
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
                  selectedCode === code ? PROGRAM_THEME[code].pill : "bg-muted text-muted-foreground"
                )}
              >
                Program {code}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={applyingRec}
            onClick={applyRecommendedPrograms}
            className={cn("h-8 text-[11px] font-semibold", theme.recBtn)}
          >
            {applyingRec ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1 h-3.5 w-3.5" />}
            อัปเดตเป็นโปรแกรม A / B / C ล่าสุด
          </Button>
          {activeProg && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openEditDialog}
              className="h-8 text-[11px] font-semibold"
            >
              <Pencil className="mr-1 h-3.5 w-3.5" />
              แก้ไขโปรแกรม
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className={cn("h-6 w-6 animate-spin", theme.timer)} /></div>
        ) : !activeProg ? (
          <p className="rounded-xl border border-dashed border-border/70 py-8 text-center text-xs text-muted-foreground">
            ยังไม่มีโปรแกรม — กด “อัปเดตเป็นโปรแกรม A / B / C ล่าสุด” ด้านบนได้เลย
          </p>
        ) : (
          <>
            {/* Workout Timer & Rest Timer */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/50 bg-muted/40 p-3.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">{activeProg.name}</p>
                {activeProg.description && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{activeProg.description}</p>
                )}
                <p className={cn("mt-1 text-3xl font-black tabular-nums", theme.timer)}>
                  {mm}:{ss}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  className={cn("h-9 text-white", running ? "bg-amber-500 hover:bg-amber-600" : theme.startBtn)}
                  onClick={() => setRunning((r) => !r)}
                >
                  {running ? <><Pause className="mr-1 h-4 w-4" /> พัก</> : <><Play className="mr-1 h-4 w-4" /> เริ่ม</>}
                </Button>
                <Button size="sm" variant="outline" className="h-9" onClick={() => { setRunning(false); setSeconds(0) }}>
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => setRestLeft(15)}>
                  <Timer className="mr-1 h-3.5 w-3.5" /> {restLeft > 0 ? `พัก ${restLeft}s` : "15s"}
                </Button>
                <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => setRestLeft(30)}>
                  30s
                </Button>
                <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => setRestLeft(60)}>
                  60s
                </Button>
              </div>
            </div>

            {/* Exercise Checklist */}
            <div className="space-y-2">
              {(activeProg.exercises || []).map((ex: any) => {
                const done = Boolean(checkedEx[ex.id])
                const guide = getWorkoutGuide(ex.name)
                return (
                  <div
                    key={ex.id}
                    className={cn(
                      "rounded-xl border p-3 text-left text-xs transition",
                      done ? "border-emerald-500/35 bg-emerald-500/5" : "border-border/60 bg-background/80"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setCheckedEx((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                      className="flex w-full items-start justify-between gap-3 text-left"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                            done ? "border-emerald-500 bg-emerald-500 text-white" : "border-border"
                          )}
                        >
                          {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </span>
                        <div className="min-w-0">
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

                    <div className="mt-2 flex items-center gap-2 pl-7">
                      {guide.image && (
                        <button
                          type="button"
                          onClick={() => setPreviewEx({ ...ex, guide })}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 transition"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          ภาพท่า
                        </button>
                      )}
                      <a
                        href={guide.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 transition"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        คลิปตัวอย่าง
                        <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                      </a>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Exercise Preview Dialog */}
            <Dialog open={Boolean(previewEx)} onOpenChange={(open) => { if (!open) setPreviewEx(null) }}>
              <DialogContent className="sm:max-w-[400px] border-border/60 bg-card">
                {previewEx && (
                  <>
                    <DialogHeader>
                      <DialogTitle className="flex items-center justify-between gap-2 pr-6 text-base">
                        <span>{previewEx.name}</span>
                        <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {previewEx.sets ? `${previewEx.sets}×${previewEx.reps}` : `${previewEx.durationSec}s`}
                        </span>
                      </DialogTitle>
                      {previewEx.instructions && (
                        <DialogDescription className="text-xs">
                          {previewEx.instructions}
                        </DialogDescription>
                      )}
                    </DialogHeader>

                    <div className="space-y-3">
                      {previewEx.guide?.image && (
                        <div className="overflow-hidden rounded-2xl border border-border/60 bg-[#FAF9F5]">
                          <img
                            src={previewEx.guide.image}
                            alt={`ตัวอย่างท่า ${previewEx.name}`}
                            className="aspect-square w-full object-contain"
                          />
                        </div>
                      )}

                      {previewEx.guide?.tip && (
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                          <strong>ทริกจัดท่า:</strong> {previewEx.guide.tip}
                        </div>
                      )}

                      <a
                        href={previewEx.guide?.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-xs font-bold text-white shadow-sm hover:bg-rose-700 transition"
                      >
                        <PlayCircle className="h-4 w-4" />
                        เปิดดูคลิปตัวอย่างบน YouTube
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </>
                )}
              </DialogContent>
            </Dialog>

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

            <Button disabled={saving} onClick={saveSession} className={cn("h-10 w-full text-white", theme.saveBtn)}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              บันทึกผลการฝึกวันนี้
            </Button>

            {/* Edit Program Dialog */}
            <Dialog open={openEdit} onOpenChange={setOpenEdit}>
              <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto border-border/60 bg-card">
                <DialogHeader>
                  <DialogTitle className="text-base">แก้ไข {activeProg?.name}</DialogTitle>
                  <DialogDescription className="text-xs">
                    เพิ่ม/ลบ/ปรับท่าออกกำลังกาย จำนวนเซ็ต หรือเวลาได้ตามความเหมาะสม
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={saveEditedProgram} className="space-y-3 pt-1">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">ชื่อโปรแกรม *</Label>
                      <Input required value={editName} onChange={(e) => setEditName(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">เวลาโดยประมาณ (นาที)</Label>
                      <Input type="number" min="1" max="180" value={editMins} onChange={(e) => setEditMins(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">คำอธิบาย</Label>
                    <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="h-9 text-xs" />
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold">รายการท่า ({editExercises.length})</Label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() =>
                          setEditExercises((prev) => [
                            ...prev,
                            { name: "", sets: "2", reps: "10", durationSec: "", restSec: "45", instructions: "" },
                          ])
                        }
                      >
                        <Plus className="mr-1 h-3 w-3" /> เพิ่มท่า
                      </Button>
                    </div>

                    <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
                      {editExercises.map((ex, idx) => (
                        <div key={idx} className="rounded-xl border border-border/60 bg-muted/30 p-2.5 space-y-2">
                          <div className="flex items-center gap-2">
                            <Input
                              required
                              placeholder="ชื่อท่า เช่น Glute Bridge"
                              value={ex.name}
                              onChange={(e) =>
                                setEditExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                              }
                              className="h-8 text-xs font-semibold"
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-red-500"
                              onClick={() => setEditExercises((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <Input
                              type="number"
                              min="1"
                              placeholder="เซ็ต"
                              value={ex.sets}
                              onChange={(e) =>
                                setEditExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, sets: e.target.value } : it)))
                              }
                              className="h-8 text-[11px]"
                            />
                            <Input
                              placeholder="ครั้ง (เช่น 10/ข้าง)"
                              value={ex.reps}
                              onChange={(e) =>
                                setEditExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, reps: e.target.value } : it)))
                              }
                              className="h-8 text-[11px]"
                            />
                            <Input
                              type="number"
                              min="5"
                              placeholder="หรือ วินาที"
                              value={ex.durationSec}
                              onChange={(e) =>
                                setEditExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, durationSec: e.target.value } : it)))
                              }
                              className="h-8 text-[11px]"
                            />
                          </div>
                          <Input
                            placeholder="คำแนะนำท่าทาง"
                            value={ex.instructions}
                            onChange={(e) =>
                              setEditExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, instructions: e.target.value } : it)))
                            }
                            className="h-8 text-[11px]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <Button type="submit" disabled={editSaving} className="h-10 w-full bg-emerald-600 text-white hover:bg-emerald-700">
                    {editSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    บันทึกการแก้ไขโปรแกรม
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </>
        )}
      </CardContent>
    </Card>
  )
}
