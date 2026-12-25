"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TaskItem } from "@/components/todo/TaskItem"
import { TaskForm } from "@/components/todo/TaskForm"
import { ListTodo, Plus, Calendar as CalendarIcon, Loader2, Folder, CheckCircle, GraduationCap } from "lucide-react"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"

function formatBkkDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(date)
}

export default function TodoPage() {
  const todayBkk = formatBkkDateKey(new Date())
  const [selectedDate, setSelectedDate] = useState<string>(todayBkk)
  const [tasks, setTasks] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [studyToday, setStudyToday] = useState<any[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [loading, setLoading] = useState(true)
  const [quickTitle, setQuickTitle] = useState("")
  const [quickAdding, setQuickAdding] = useState(false)

  // Dialog Controls
  const [openAdd, setOpenAdd] = useState(false)
  const [editTask, setEditTask] = useState<any | null>(null)

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/todo/categories")
      if (res.ok) setCategories(await res.json())
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchTasks = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/todo/tasks?date=${selectedDate}`)
      if (res.ok) setTasks(await res.json())
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    fetchTasks()
    fetchCategories()
    fetch("/api/study/summary")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.todaySchedules) setStudyToday(d.todaySchedules)
      })
      .catch(() => {})
  }, [fetchTasks, fetchCategories])

  const handleToggleStatus = async (task: any) => {
    const nextStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED"
    try {
      const res = await fetch("/api/todo/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...task,
          status: nextStatus
        })
      })

      if (!res.ok) throw new Error()
      toast.success(nextStatus === "COMPLETED" ? "สำเร็จงานแล้ว! 🎉" : "เปลี่ยนสถานะงาน")
      fetchTasks()
    } catch {
      toast.error("อัปเดตสถานะงานไม่สำเร็จ")
    }
  }

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const title = quickTitle.trim()
    if (!title) return
    setQuickAdding(true)
    try {
      const res = await fetch("/api/todo/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          date: selectedDate,
          priority: "MEDIUM",
          status: "PENDING",
          categoryId: selectedCategory !== "all" ? selectedCategory : null,
          isRecurring: false,
        }),
      })
      if (!res.ok) throw new Error()
      setQuickTitle("")
      toast.success("เพิ่มงานแล้ว")
      fetchTasks()
    } catch {
      toast.error("เพิ่มงานไม่สำเร็จ")
    } finally {
      setQuickAdding(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("ต้องการลบงานนี้ออกใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/todo/tasks?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบงานเสร็จสิ้น!")
      fetchTasks()
    } catch {
      toast.error("ลบงานไม่สำเร็จ")
    }
  }

  // Filter tasks by Category
  const filteredTasks = tasks.filter(t => {
    if (selectedCategory === "all") return true
    return t.categoryId === selectedCategory
  })

  // Calculation stats for the day
  const totalCount = tasks.length
  const completedCount = tasks.filter(t => t.status === "COMPLETED").length
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  // Quick horizontal dates list around selectedDate (prev 3 days and next 3 days)
  const getHorizontalDates = () => {
    const dates = []
    for (let i = -3; i <= 3; i++) {
      const d = new Date()
      d.setDate(d.getDate() + i)
      dates.push(d)
    }
    return dates
  }

  const dateList = getHorizontalDates()

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            งานวันนี้
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            จัดการเช็กลิสต์และงานประจำในแต่ละวัน
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card/90 px-3 py-1.5 shadow-sm">
            <CalendarIcon className="h-4 w-4 text-violet-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="border-none bg-transparent text-xs font-semibold text-foreground focus:outline-none sm:text-sm"
            />
          </div>

          <Button
            onClick={() => { setEditTask(null); setOpenAdd(true); }}
            className="min-h-[40px] bg-violet-600 text-white shadow-sm hover:bg-violet-700"
          >
            <Plus className="mr-1 h-4 w-4" /> เพิ่มงาน
          </Button>
        </div>
      </div>

      {/* Horizontal Calendar Bar (Asia/Bangkok) */}
      <div className="flex items-center justify-between gap-1.5 overflow-x-auto rounded-2xl border border-border/60 bg-card/85 p-1.5 shadow-sm">
        {dateList.map((d) => {
          const dStr = formatBkkDateKey(d)
          const isSelected = dStr === selectedDate
          const isTodayDate = dStr === todayBkk
          
          return (
            <button
              key={dStr}
              onClick={() => setSelectedDate(dStr)}
              className={`flex min-w-[54px] flex-1 flex-col items-center rounded-xl px-1 py-2 transition-all ${
                isSelected 
                  ? "bg-violet-600 text-white shadow-sm font-bold" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="text-[10px] font-semibold">
                {d.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", weekday: "short" })}
              </span>
              <span className="mt-0.5 text-base font-bold tabular-nums">
                {d.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric" })}
              </span>
              {isTodayDate && !isSelected && (
                <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-violet-500" />
              )}
            </button>
          )
        })}
      </div>

      {/* Stats and Categories filters */}
      <div className="grid gap-6 md:grid-cols-4">
        {/* Left Column: Progress stats & quick categorizations */}
        <div className="md:col-span-1 space-y-6">
          {/* Progress Card */}
          <Card className="glass-card shadow-lg border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">ความสำเร็จของวัน</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-3xl font-black text-violet-500">
                  {completionPct}%
                </span>
                <span className="text-xs text-muted-foreground ml-1">ทำเสร็จแล้ว</span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-full bg-secondary/50 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-violet-500 rounded-full transition-all duration-700"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground font-semibold">
                  <span>เสร็จ {completedCount} งาน</span>
                  <span>ทั้งหมด {totalCount} งาน</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Categories Filter Card */}
          <Card className="glass-card shadow-lg border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-1.5">
                <Folder className="h-4 w-4 text-violet-500" />
                หมวดหมู่งาน
              </CardTitle>
            </CardHeader>
            <CardContent className="p-2 space-y-1">
              <button
                onClick={() => setSelectedCategory("all")}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex justify-between items-center transition-colors ${
                  selectedCategory === "all" 
                    ? "bg-violet-500/10 text-violet-500 dark:text-violet-400 font-bold" 
                    : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>ทั้งหมด</span>
                <span className="bg-secondary/80 px-1.5 py-0.5 rounded text-[10px]">{tasks.length}</span>
              </button>
              {categories.map(cat => {
                const count = tasks.filter(t => t.categoryId === cat.id).length
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex justify-between items-center transition-colors ${
                      selectedCategory === cat.id 
                        ? "bg-violet-500/10 text-violet-500 dark:text-violet-400 font-bold" 
                        : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cat.color }} />
                      {cat.name}
                    </span>
                    <span className="bg-secondary/80 px-1.5 py-0.5 rounded text-[10px]">{count}</span>
                  </button>
                )
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Tasks List */}
        <div className="md:col-span-3 space-y-4">
          <Card className="glass-card shadow-lg border-white/10 min-h-[400px]">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <ListTodo className="h-5 w-5 text-violet-500" />
                รายการสิ่งที่ต้องทำ (To-Do List)
              </CardTitle>
              <CardDescription>
                แผนงานทั้งหมดสำหรับวันที่ {new Date(selectedDate).toLocaleDateString("th-TH", { day: "numeric", month: "long" })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Quick Add Task Bar */}
              <form onSubmit={handleQuickAdd} className="flex gap-2">
                <Input
                  placeholder="พิมพ์ชื่องานแล้วกด Enter เพื่อเพิ่มด่วน..."
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="h-10 bg-background/80 text-sm"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={quickAdding || !quickTitle.trim()}
                  className="h-10 shrink-0 bg-violet-600 px-3.5 text-white hover:bg-violet-700"
                >
                  {quickAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </form>

              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground text-sm border border-dashed border-border/70 rounded-2xl bg-muted/20">
                  <CheckCircle className="h-10 w-10 text-violet-500/30 mx-auto mb-2" />
                  ไม่มีงานค้างสำหรับวันที่เลือก
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Show pending tasks first, sorted by priority then dueTime */}
                  {[...filteredTasks]
                    .sort((a, b) => {
                      if (a.status === "COMPLETED" && b.status !== "COMPLETED") return 1
                      if (a.status !== "COMPLETED" && b.status === "COMPLETED") return -1
                      const pw: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 }
                      const pDiff = (pw[b.priority] || 2) - (pw[a.priority] || 2)
                      if (pDiff !== 0) return pDiff
                      if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime)
                      if (a.dueTime) return -1
                      if (b.dueTime) return 1
                      return a.sortOrder - b.sortOrder
                    })
                    .map(task => (
                      <TaskItem 
                        key={task.id} 
                        task={task} 
                        onToggleStatus={() => handleToggleStatus(task)} 
                        onEdit={() => { setEditTask(task); setOpenAdd(true); }} 
                        onDelete={() => handleDelete(task.id)} 
                      />
                    ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Study Schedule for Today (only when viewing today) */}
          {selectedDate === todayBkk && studyToday.length > 0 && (
            <Card className="mt-4 border-sky-500/20 bg-card/90 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <GraduationCap className="h-4 w-4 text-sky-500" />
                  ตารางอ่านหนังสือวันนี้
                </CardTitle>
                <CardDescription className="text-xs">ดึงมาจากแผนการเรียนอัตโนมัติ</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {studyToday.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/75 px-3 py-2 text-xs"
                    style={{ borderLeft: `3px solid ${s.color || "#0ea5e9"}` }}
                  >
                    <span className="truncate font-semibold text-foreground">{s.title}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {s.startTime} - {s.endTime}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Forms Dialogs */}
      <Dialog open={openAdd} onOpenChange={(v) => { setOpenAdd(v); if(!v) setEditTask(null); }}>
        <DialogContent className="sm:max-w-[425px] glass-card border-white/10">
          <DialogHeader>
            <DialogTitle>{editTask ? "แก้ไขรายละเอียดงาน" : "เพิ่มงานใหม่เข้าลิตส์"}</DialogTitle>
            <DialogDescription>ตั้งค่าหัวข้องาน กำหนดส่ง และหมวดหมู่การแจ้งเตือน</DialogDescription>
          </DialogHeader>
          <TaskForm
            initialData={editTask}
            selectedDate={selectedDate}
            onSuccess={() => {
              setOpenAdd(false);
              setEditTask(null);
              fetchTasks();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
