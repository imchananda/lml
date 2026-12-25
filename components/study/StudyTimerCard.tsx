"use client"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Timer, Play, Pause, RotateCcw, Save, Loader2, BookOpen } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type BookOption = { id: string; title: string; currentPage: number; totalPages: number }
type SubjectOption = { id: string; name: string }

const PRESETS = [25, 45, 60] as const

export function StudyTimerCard({
  subjects = [],
  onSaved,
}: {
  subjects?: SubjectOption[]
  onSaved?: () => void
}) {
  const [presetMin, setPresetMin] = useState<number>(25)
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60)
  const [running, setRunning] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  const [books, setBooks] = useState<BookOption[]>([])
  const [subjectId, setSubjectId] = useState("")
  const [bookId, setBookId] = useState("")
  const [pagesRead, setPagesRead] = useState("")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    fetch("/api/study/books")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => setBooks(Array.isArray(list) ? list : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) clearInterval(intervalRef.current)
      return
    }
    intervalRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          toast.success("ครบเวลาแล้ว! กดบันทึกเวลาอ่านได้เลย")
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [running])

  const selectPreset = (min: number) => {
    setRunning(false)
    setPresetMin(min)
    setSecondsLeft(min * 60)
    setElapsedSeconds(0)
  }

  const resetTimer = () => {
    setRunning(false)
    setSecondsLeft(presetMin * 60)
    setElapsedSeconds(0)
  }

  const handleSaveSession = async () => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60) || presetMin)
    setSaving(true)
    try {
      const res = await fetch("/api/study/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: new Date().toISOString(),
          durationMinutes: minutes,
          pagesRead: pagesRead ? Number(pagesRead) : null,
          subjectId: subjectId || null,
          bookId: bookId || null,
          note: note.trim() || `จับเวลาอ่าน ${minutes} นาที`,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(
        bookId && pagesRead
          ? `บันทึกเวลาอ่าน ${minutes} นาที + อัปเดตหน้าหนังสืออัตโนมัติแล้ว`
          : `บันทึกเวลาอ่าน ${minutes} นาทีเรียบร้อย`
      )
      resetTimer()
      setPagesRead("")
      setNote("")
      onSaved?.()
    } catch {
      toast.error("บันทึกเวลาอ่านไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0")
  const ss = String(secondsLeft % 60).padStart(2, "0")
  const progressPct = presetMin > 0 ? Math.min(100, Math.round(((presetMin * 60 - secondsLeft) / (presetMin * 60)) * 100)) : 0

  return (
    <Card className="border-sky-500/25 bg-card/90 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Timer className="h-5 w-5 text-sky-500" />
              จับเวลาอ่านหนังสือ (Pomodoro)
            </CardTitle>
            <CardDescription className="text-xs">
              จับเวลาแล้วบันทึกเป็นชั่วโมงเรียน + อัปเดตหน้าหนังสือที่อ่านได้อัตโนมัติ
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            {PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => selectPreset(min)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition",
                  presetMin === min
                    ? "bg-sky-600 text-white shadow-sm"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                {min} นาที
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Timer Display + Controls */}
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/50 bg-muted/40 p-4 sm:flex-row sm:justify-between">
          <div className="text-center sm:text-left">
            <p className="text-4xl font-black tracking-tight tabular-nums text-sky-600 dark:text-sky-400">
              {mm}:{ss}
            </p>
            <p className="text-xs text-muted-foreground">
              {running ? "กำลังโฟกัสอ่านหนังสือ..." : elapsedSeconds > 0 ? `จับเวลาไปแล้ว ${Math.max(1, Math.round(elapsedSeconds / 60))} นาที` : `โหมด ${presetMin} นาที`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className={cn(
                "min-h-[40px] px-4 text-white",
                running ? "bg-amber-500 hover:bg-amber-600" : "bg-sky-600 hover:bg-sky-700"
              )}
              onClick={() => setRunning((r) => !r)}
            >
              {running ? (
                <>
                  <Pause className="mr-1.5 h-4 w-4" /> พัก
                </>
              ) : (
                <>
                  <Play className="mr-1.5 h-4 w-4" /> เริ่มอ่าน
                </>
              )}
            </Button>
            <Button size="sm" variant="outline" className="min-h-[40px]" onClick={resetTimer}>
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-sky-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Quick Save to StudySession + Auto-update Book */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="เลือกวิชา"
            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">วิชา (ไม่บังคับ)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            aria-label="เลือกหนังสือ"
            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">ผูกหนังสือ (อัปเดตหน้าอัตโนมัติ)</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({b.currentPage}/{b.totalPages})
              </option>
            ))}
          </select>

          <Input
            type="number"
            min="0"
            placeholder="จำนวนหน้าที่อ่านได้"
            value={pagesRead}
            onChange={(e) => setPagesRead(e.target.value)}
            className="h-9 text-xs"
          />

          <Button
            size="sm"
            disabled={saving}
            onClick={handleSaveSession}
            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            บันทึกเวลาอ่าน
          </Button>
        </div>

        {bookId && (
          <p className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400">
            <BookOpen className="h-3.5 w-3.5" />
            เมื่อกดบันทึก ระบบจะบวกจำนวนหน้าเข้าเล่มที่เลือกให้โดยอัตโนมัติ
          </p>
        )}
      </CardContent>
    </Card>
  )
}
