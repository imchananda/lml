"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Target, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { HealthGoalCard } from "@/components/health/HealthGoalCard"

const goalTypes = [
  { value: "WEIGHT_LOSS", label: "ลดน้ำหนัก", unit: "kg" },
  { value: "WEIGHT_GAIN", label: "เพิ่มน้ำหนัก", unit: "kg" },
  { value: "MAINTAIN", label: "รักษาน้ำหนัก", unit: "kg" },
  { value: "BODY_FAT_REDUCTION", label: "ลดเปอร์เซ็นต์ไขมัน", unit: "%" },
  { value: "MUSCLE_GAIN", label: "เพิ่มมวลกล้ามเนื้อ", unit: "kg" },
]

export function HealthGoalsPanel() {
  const [goals, setGoals] = useState<any[]>([])
  const [latestMetric, setLatestMetric] = useState<{
    weightKg?: number | null
    bodyFatPct?: number | null
    muscleMassKg?: number | null
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [goalType, setGoalType] = useState<string>("WEIGHT_LOSS")
  const [startValue, setStartValue] = useState<string>("")
  const [targetValue, setTargetValue] = useState<string>("")
  const [currentValue, setCurrentValue] = useState<string>("")
  const [deadline, setDeadline] = useState<string>("")

  const fetchGoals = useCallback(async () => {
    setLoading(true)
    try {
      const [goalRes, metricRes] = await Promise.all([
        fetch("/api/health/goals", { cache: "no-store" }),
        fetch("/api/health/metrics", { cache: "no-store" }),
      ])
      if (goalRes.ok) {
        setGoals(await goalRes.json())
      }
      if (metricRes.ok) {
        const metrics = await metricRes.json()
        if (Array.isArray(metrics) && metrics.length > 0) {
          setLatestMetric(metrics[0])
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchGoals()
  }, [fetchGoals])

  const onSubmitGoal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!startValue || !targetValue || !currentValue) {
      toast.error("กรุณากรอกข้อมูลให้ครบถ้วน")
      return
    }

    setSaving(true)
    try {
      const selectedType = goalTypes.find((t) => t.value === goalType)
      const res = await fetch("/api/health/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: goalType,
          startValue: Number(startValue),
          targetValue: Number(targetValue),
          currentValue: Number(currentValue),
          unit: selectedType?.unit || "kg",
          deadline: deadline || null,
          status: "IN_PROGRESS",
        }),
      })

      if (!res.ok) throw new Error()
      toast.success("บันทึกเป้าหมายสุขภาพสำเร็จ! 🎯")
      setStartValue("")
      setTargetValue("")
      setCurrentValue("")
      setDeadline("")
      fetchGoals()
    } catch {
      toast.error("บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      const goal = goals.find((g) => g.id === id)
      const res = await fetch("/api/health/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          type: goal.type,
          startValue: goal.startValue,
          targetValue: goal.targetValue,
          currentValue: goal.currentValue,
          unit: goal.unit,
          deadline: goal.deadline,
          status: newStatus,
        }),
      })

      if (!res.ok) throw new Error()
      toast.success(`อัปเดตสถานะเป็น ${newStatus === "COMPLETED" ? "สำเร็จแล้ว!" : "ยกเลิกแล้ว"}`)
      fetchGoals()
    } catch {
      toast.error("อัปเดตสถานะไม่สำเร็จ")
    }
  }

  const getLatestForType = (type: string): number | null => {
    if (!latestMetric) return null
    if (type === "BODY_FAT_REDUCTION") return latestMetric.bodyFatPct ?? null
    if (type === "MUSCLE_GAIN") return latestMetric.muscleMassKg ?? null
    return latestMetric.weightKg ?? null
  }

  useEffect(() => {
    if (!currentValue && latestMetric) {
      const synced = getLatestForType(goalType)
      if (synced !== null && synced !== undefined) {
        setCurrentValue(String(synced))
      }
    }
  }, [goalType, latestMetric, currentValue])

  const activeGoal = goals.find((g) => g.status === "IN_PROGRESS")
  const pastGoals = goals.filter((g) => g.status !== "IN_PROGRESS")
  const syncedCurrent = activeGoal ? getLatestForType(activeGoal.type) : null
  const displayCurrent = syncedCurrent ?? activeGoal?.currentValue ?? 0

  const activeGoalUI = activeGoal
    ? {
        id: activeGoal.id,
        type: activeGoal.type,
        start: activeGoal.startValue,
        target: activeGoal.targetValue,
        current: displayCurrent,
        progressPct: (() => {
          const diffTotal = Math.abs(activeGoal.startValue - activeGoal.targetValue)
          const diffCurrent = Math.abs(displayCurrent - activeGoal.targetValue)
          if (diffTotal === 0) return 100
          const pct = Math.min(100, Math.round(((diffTotal - diffCurrent) / diffTotal) * 100))
          return pct < 0 ? 0 : pct
        })(),
        deadline: activeGoal.deadline,
        status: activeGoal.status,
      }
    : null

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {/* Left column: Setup goal */}
      <div className="md:col-span-1 space-y-4">
        <Card className="glass-card border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold">ตั้งเป้าหมายสุขภาพใหม่</CardTitle>
            <CardDescription className="text-xs">
              การตั้งเป้าหมายใหม่จะเปลี่ยนสถานะเป้าหมายเดิมเป็นยกเลิกอัตโนมัติ
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmitGoal} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="goalType" className="text-xs">ประเภทเป้าหมาย</Label>
                <select
                  id="goalType"
                  value={goalType}
                  onChange={(e) => setGoalType(e.target.value)}
                  className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
                >
                  {goalTypes.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} ({t.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="startValue" className="text-xs">เริ่มต้น</Label>
                  <Input
                    id="startValue"
                    type="number"
                    step="0.001"
                    required
                    value={startValue}
                    onChange={(e) => setStartValue(e.target.value)}
                    placeholder="80"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="currentValue" className="text-xs">ปัจจุบัน</Label>
                  <Input
                    id="currentValue"
                    type="number"
                    step="0.001"
                    required
                    value={currentValue}
                    onChange={(e) => setCurrentValue(e.target.value)}
                    placeholder="78"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="targetValue" className="text-xs">เป้าหมาย</Label>
                  <Input
                    id="targetValue"
                    type="number"
                    step="0.001"
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    placeholder="70"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="deadline" className="text-xs">วันกำหนดเป้าหมาย</Label>
                <Input
                  id="deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                disabled={saving}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white h-10 rounded-xl shadow-sm transition-all"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                ตั้งเป้าหมายสุขภาพ
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Right column: Current and past goals */}
      <div className="md:col-span-2 space-y-4">
        <Card className="glass-card border-amber-500/25 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex flex-wrap items-center justify-between gap-2">
              <span>เป้าหมายปัจจุบัน</span>
              {activeGoalUI && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 text-xs h-8 rounded-lg"
                    onClick={() => handleUpdateStatus(activeGoalUI.id, "COMPLETED")}
                  >
                    สำเร็จแล้ว
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs h-8 rounded-lg"
                    onClick={() => handleUpdateStatus(activeGoalUI.id, "CANCELLED")}
                  >
                    ยกเลิก
                  </Button>
                </div>
              )}
            </CardTitle>
            <CardDescription className="text-xs">
              ดึงค่าล่าสุดจากแท็บน้ำหนักอัตโนมัติ
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeGoalUI ? (
              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15">
                <HealthGoalCard goal={activeGoalUI} />
              </div>
            ) : (
              <div className="text-center py-10 text-muted-foreground text-sm border border-dashed border-border/70 rounded-2xl">
                <Target className="h-9 w-9 text-amber-500/30 mx-auto mb-2" />
                ยังไม่มีเป้าหมายที่กำลังดำเนินการ
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold">ประวัติเป้าหมายที่ผ่านมา</CardTitle>
            <CardDescription className="text-xs">เป้าหมายสุขภาพที่บรรลุผลหรือสิ้นสุดลงแล้ว</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
              </div>
            ) : pastGoals.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground text-xs">
                ไม่มีประวัติเป้าหมายที่ผ่านมา
              </div>
            ) : (
              <div className="space-y-2.5">
                {pastGoals.map((g) => {
                  const labelObj = goalTypes.find((typeObj) => typeObj.value === g.type)
                  const isSuccess = g.status === "COMPLETED"

                  return (
                    <div
                      key={g.id}
                      className="flex justify-between items-center p-3 rounded-xl bg-muted/40 border border-border/60 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{labelObj?.label || g.type}</p>
                        <span className="text-xs text-muted-foreground">
                          เริ่ม {g.startValue} {g.unit} → เป้า {g.targetValue} {g.unit} (ล่าสุด {g.currentValue} {g.unit})
                        </span>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full ${
                          isSuccess
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {isSuccess ? "สำเร็จ" : "ยกเลิก"}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
