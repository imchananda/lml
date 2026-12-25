"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"

type TaskData = {
  id?: string
  title: string
  description?: string | null
  date?: string | Date
  dueTime?: string | null
  priority: "LOW" | "MEDIUM" | "HIGH"
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
  categoryId?: string | null
  isRecurring?: boolean
  recurFrequency?: "DAILY" | "WEEKLY" | "MONTHLY" | null
}

function formatBkkDateInput(date?: Date | string) {
  const d = date ? new Date(date) : new Date()
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d)
}

export function TaskForm({
  onSuccess,
  initialData,
  selectedDate,
}: {
  onSuccess?: () => void
  initialData?: TaskData | null
  selectedDate?: string
}) {
  const [loading, setLoading] = useState(false)

  const [title, setTitle] = useState(initialData?.title || "")
  const [description, setDescription] = useState(initialData?.description || "")
  const [dueTime, setDueTime] = useState(initialData?.dueTime || "")
  const [priority, setPriority] = useState<TaskData["priority"]>(initialData?.priority || "MEDIUM")
  const [status, setStatus] = useState<TaskData["status"]>(initialData?.status || "PENDING")
  const [isRecurring, setIsRecurring] = useState(initialData?.isRecurring || false)
  const [recurFrequency, setRecurFrequency] = useState<string>(initialData?.recurFrequency || "DAILY")

  const defaultDate = initialData?.date
    ? formatBkkDateInput(initialData.date)
    : selectedDate || formatBkkDateInput()

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("กรุณาระบุชื่อรายการงาน")
      return
    }

    setLoading(true)
    const fd = new FormData(e.currentTarget)

    try {
      const res = await fetch("/api/todo/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: initialData?.id,
          title: title.trim(),
          description: description.trim() || null,
          date: fd.get("date"),
          dueTime: dueTime || null,
          priority,
          status,
          categoryId: null,
          isRecurring,
          recurFrequency: isRecurring ? recurFrequency : null,
        }),
      })

      if (!res.ok) throw new Error()
      toast.success(initialData ? "อัปเดตงานสำเร็จ" : "เพิ่มงานใหม่แล้ว")
      if (onSuccess) onSuccess()
    } catch {
      toast.error("บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 pt-2">
      <div className="space-y-1.5">
        <Label htmlFor="title" className="text-xs font-semibold">
          ชื่องาน *
        </Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="เช่น ส่งรายงานประชุม, ไปวิ่งออกกำลังกาย..."
          className="h-10"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description" className="text-xs font-semibold">
          รายละเอียดเพิ่มเติม
        </Label>
        <Input
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="โน้ตย่อหรือรายละเอียดงาน"
          className="h-10"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="date" className="text-xs font-semibold">
            วันที่
          </Label>
          <Input id="date" name="date" type="date" required defaultValue={defaultDate} className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="dueTime" className="text-xs font-semibold">
            เวลาแจ้งเตือน (ไม่บังคับ)
          </Label>
          <Input
            id="dueTime"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            className="h-10"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="priority" className="text-xs font-semibold">
          ความสำคัญ
        </Label>
        <select
          id="priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskData["priority"])}
          className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40"
        >
          <option value="LOW">ต่ำ</option>
          <option value="MEDIUM">ปานกลาง</option>
          <option value="HIGH">สูง</option>
        </select>
      </div>

      {initialData && (
        <div className="space-y-1.5">
          <Label htmlFor="status" className="text-xs font-semibold">
            สถานะงาน
          </Label>
          <select
            id="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskData["status"])}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40"
          >
            <option value="PENDING">ยังไม่ทำ</option>
            <option value="IN_PROGRESS">กำลังทำ</option>
            <option value="COMPLETED">เสร็จแล้ว</option>
            <option value="CANCELLED">ยกเลิก</option>
          </select>
        </div>
      )}

      {/* Recurring Tasks Option */}
      <div className="space-y-2 rounded-xl border border-border/60 bg-muted/40 p-3">
        <label htmlFor="isRecurring" className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
          <input
            id="isRecurring"
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="h-4 w-4 rounded accent-violet-600"
          />
          ตั้งเป็นงานที่เกิดซ้ำต่อเนื่อง
        </label>
        {isRecurring && (
          <div className="space-y-1 pt-1">
            <Label htmlFor="recurFrequency" className="text-[11px] font-medium text-muted-foreground">
              ความถี่ในการทำซ้ำ
            </Label>
            <select
              id="recurFrequency"
              value={recurFrequency}
              onChange={(e) => setRecurFrequency(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
            >
              <option value="DAILY">ทุกวัน</option>
              <option value="WEEKLY">ทุกสัปดาห์</option>
              <option value="MONTHLY">ทุกเดือน</option>
            </select>
          </div>
        )}
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="mt-2 h-11 w-full rounded-xl bg-violet-600 text-sm font-bold text-white shadow-md hover:bg-violet-700"
      >
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {initialData ? "บันทึกการแก้ไข" : "เพิ่มงานลงรายการ"}
      </Button>
    </form>
  )
}
