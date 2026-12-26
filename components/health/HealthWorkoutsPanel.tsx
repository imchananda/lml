"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { WorkoutForm } from "@/components/health/WorkoutForm"
import { HealthWorkoutProgramsPanel } from "@/components/health/management/HealthWorkoutProgramsPanel"
import { Plus, Trash2, Edit2, Loader2, Dumbbell, Calendar as CalendarIcon, Clock, Zap } from "lucide-react"
import { toast } from "sonner"

type WorkoutLog = {
  id: string
  date: string
  workoutType: "CARDIO" | "STRENGTH" | "FLEXIBILITY" | "SPORTS" | "OTHER"
  name: string
  durationMinutes: number
  caloriesBurned?: number | null
  sets?: number | null
  reps?: number | null
  weightKg?: number | null
  note?: string | null
}

const typeConfig = {
  CARDIO: { label: "คาร์ดิโอ", color: "text-red-500", bg: "bg-red-500/10" },
  STRENGTH: { label: "เวทเทรนนิ่ง", color: "text-amber-500", bg: "bg-amber-500/10" },
  FLEXIBILITY: { label: "ยืดเหยียด/โยคะ", color: "text-emerald-500", bg: "bg-emerald-500/10" },
  SPORTS: { label: "เล่นกีฬา", color: "text-sky-500", bg: "bg-sky-500/10" },
  OTHER: { label: "อื่นๆ", color: "text-purple-500", bg: "bg-purple-500/10" },
}

export function HealthWorkoutsPanel({ onChanged }: { onChanged?: () => void }) {
  const [logs, setLogs] = useState<WorkoutLog[]>([])
  const [loading, setLoading] = useState(true)
  const [openAdd, setOpenAdd] = useState(false)
  const [editLog, setEditLog] = useState<WorkoutLog | null>(null)

  const [weeklyCount, setWeeklyCount] = useState(0)
  const [weeklyDuration, setWeeklyDuration] = useState(0)
  const [weeklyBurned, setWeeklyBurned] = useState(0)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/workouts", { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setLogs(data)

        const sevenDaysAgo = new Date()
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

        const recentLogs = data.filter((item: WorkoutLog) => new Date(item.date) >= sevenDaysAgo)
        setWeeklyCount(recentLogs.length)
        setWeeklyDuration(recentLogs.reduce((s: number, item: WorkoutLog) => s + item.durationMinutes, 0))
        setWeeklyBurned(recentLogs.reduce((s: number, item: WorkoutLog) => s + (item.caloriesBurned || 0), 0))
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const handleDelete = async (id: string) => {
    if (!confirm("ต้องการลบประวัติการออกกำลังกายรายการนี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/health/workouts?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการออกกำลังกายเรียบร้อยแล้ว!")
      fetchLogs()
      onChanged?.()
    } catch {
      toast.error("ลบข้อมูลไม่สำเร็จ")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => {
            setEditLog(null)
            setOpenAdd(true)
          }}
          className="h-9 bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700 rounded-full shadow-sm"
        >
          <Plus className="mr-1 h-4 w-4" />
          บันทึกออกกำลังกาย
        </Button>
      </div>

      {/* Weekly Stats Row */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Card className="glass-card border-border/60 shadow-sm">
          <CardContent className="p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-amber-500/10 text-amber-500 shrink-0">
              <Dumbbell className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] sm:text-xs text-muted-foreground block font-semibold truncate">7 วันล่าสุด</span>
              <span className="text-base sm:text-2xl font-black text-amber-500 tabular-nums">{weeklyCount} ครั้ง</span>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-border/60 shadow-sm">
          <CardContent className="p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-emerald-500/10 text-emerald-500 shrink-0">
              <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] sm:text-xs text-muted-foreground block font-semibold truncate">เวลาสะสม</span>
              <span className="text-base sm:text-2xl font-black text-emerald-500 tabular-nums">{weeklyDuration} นาที</span>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-border/60 shadow-sm">
          <CardContent className="p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-red-500/10 text-red-500 shrink-0">
              <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] sm:text-xs text-muted-foreground block font-semibold truncate">เผาผลาญ</span>
              <span className="text-base sm:text-2xl font-black text-red-500 tabular-nums">{weeklyBurned} kcal</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Workout History Table */}
      <Card className="glass-card border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-amber-500" />
            ประวัติการออกกำลังกาย
          </CardTitle>
          <CardDescription className="text-xs">รายการกิจกรรมทั้งหมดที่บันทึกไว้</CardDescription>
        </CardHeader>
        <CardContent className="p-0 sm:p-6 sm:pt-0">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-sm">
              ยังไม่มีประวัติการออกกำลังกาย กดปุ่ม &quot;บันทึกออกกำลังกาย&quot; เพื่อเริ่มบันทึก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-border/60">
                    <TableHead>วันที่</TableHead>
                    <TableHead>ประเภท</TableHead>
                    <TableHead>กิจกรรม</TableHead>
                    <TableHead className="text-right">เวลา</TableHead>
                    <TableHead className="text-right">เซ็ต/น้ำหนัก</TableHead>
                    <TableHead className="text-right">เผาผลาญ</TableHead>
                    <TableHead className="w-[84px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((item) => {
                    const config = typeConfig[item.workoutType] || typeConfig.OTHER
                    return (
                      <TableRow key={item.id} className="hover:bg-muted/30 border-border/50">
                        <TableCell className="font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs">
                            <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                            {new Date(item.date).toLocaleDateString("th-TH", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={`whitespace-nowrap text-[11px] font-bold px-2 py-0.5 rounded-full ${config.bg} ${config.color}`}>
                            {config.label}
                          </span>
                        </TableCell>
                        <TableCell className="font-semibold text-foreground text-xs sm:text-sm">
                          {item.name}
                        </TableCell>
                        <TableCell className="text-right font-bold text-amber-500 whitespace-nowrap text-xs sm:text-sm">
                          {item.durationMinutes} นาที
                        </TableCell>
                        <TableCell className="text-right text-xs whitespace-nowrap">
                          {item.workoutType === "STRENGTH" && item.sets ? (
                            <span className="font-semibold text-muted-foreground">
                              {item.sets}×{item.reps || 0} ({item.weightKg || 0} กก.)
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-extrabold text-red-500 whitespace-nowrap text-xs sm:text-sm">
                          {item.caloriesBurned ? `${item.caloriesBurned} kcal` : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                              onClick={() => {
                                setEditLog(item)
                                setOpenAdd(true)
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-red-500"
                              onClick={() => handleDelete(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <HealthWorkoutProgramsPanel
        onChanged={() => {
          fetchLogs()
          onChanged?.()
        }}
      />

      <Dialog
        open={openAdd}
        onOpenChange={(v) => {
          setOpenAdd(v)
          if (!v) setEditLog(null)
        }}
      >
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>{editLog ? "แก้ไขบันทึกการออกกำลังกาย" : "บันทึกการออกกำลังกาย"}</DialogTitle>
            <DialogDescription>บันทึกรายละเอียดการออกกำลังกายและการเผาผลาญพลังงาน</DialogDescription>
          </DialogHeader>
          <WorkoutForm
            initialData={editLog}
            onSuccess={() => {
              setOpenAdd(false)
              setEditLog(null)
              fetchLogs()
              onChanged?.()
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
