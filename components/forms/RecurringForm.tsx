"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, ArrowDownRight, ArrowUpRight } from "lucide-react"
import { toast } from "sonner"

export function RecurringForm({
  onSuccess,
  defaultType = "INCOME",
  initialData,
}: {
  onSuccess: () => void
  defaultType?: "INCOME" | "EXPENSE"
  initialData?: any
}) {
  const [loading, setLoading] = useState(false)
  const [type, setType] = useState<"INCOME" | "EXPENSE">(initialData?.type || defaultType)
  const [freq, setFreq] = useState(initialData?.frequency || "MONTHLY")
  const [categories, setCategories] = useState<{ id: string; name: string; type: string }[]>([])
  const [categoryId, setCategoryId] = useState(initialData?.category?.id || initialData?.categoryId || "")

  const defaultName = initialData?.name || ""
  const defaultAmount = initialData?.amount || ""
  const defaultDayOfMonth = initialData?.dayOfMonth || ""

  useEffect(() => {
    fetch("/api/finance/categories")
      .then((r) => r.json())
      .then((cats) => {
        if (Array.isArray(cats)) setCategories(cats)
      })
      .catch(() => {})
  }, [])

  const filteredCats = categories.filter((c) => c.type === type)

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    const fd = new FormData(e.currentTarget)
    try {
      const isEdit = Boolean(initialData?.id)
      const res = await fetch("/api/finance/recurring", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: initialData?.id,
          name: String(fd.get("name") || "").trim(),
          amount: Number(fd.get("amount")),
          type,
          frequency: freq,
          dayOfMonth: fd.get("dayOfMonth") ? Number(fd.get("dayOfMonth")) : null,
          categoryId: categoryId || null,
        }),
      })
      if (!res.ok) throw new Error()
      onSuccess()
    } catch {
      toast.error("บันทึกรายการไม่สำเร็จ กรุณาลองใหม่")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 pt-2">
      {/* Type Toggle */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setType("EXPENSE")
            setCategoryId("")
          }}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border p-2 text-sm font-semibold transition-all ${
            type === "EXPENSE"
              ? "border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              : "border-transparent bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <ArrowDownRight className="h-4 w-4" />
          <span>รายจ่าย</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setType("INCOME")
            setCategoryId("")
          }}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border p-2 text-sm font-semibold transition-all ${
            type === "INCOME"
              ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-transparent bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>รายรับ</span>
        </button>
      </div>

      {/* Name */}
      <div className="space-y-1.5">
        <Label htmlFor="rec-name" className="text-xs font-semibold">
          ชื่อรายการ
        </Label>
        <Input
          id="rec-name"
          name="name"
          required
          defaultValue={defaultName}
          placeholder="เช่น เงินเดือน, ค่าเช่าบ้าน, งบกินรายเดือน"
          className="h-10"
        />
      </div>

      {/* Amount & Day of Month */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rec-amount" className="text-xs font-semibold">
            ยอดเงิน (฿)
          </Label>
          <Input
            id="rec-amount"
            name="amount"
            type="number"
            step="0.001"
            min="0"
            required
            defaultValue={defaultAmount}
            placeholder="0.00"
            className="h-10 font-semibold tabular-nums"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-day" className="text-xs font-semibold">
            วันที่รับ/จ่าย (1–31)
          </Label>
          <Input
            id="rec-day"
            name="dayOfMonth"
            type="number"
            min="1"
            max="31"
            defaultValue={defaultDayOfMonth}
            placeholder="เช่น 25"
            className="h-10 tabular-nums"
          />
        </div>
      </div>

      {/* Frequency & Category aligned evenly */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rec-freq" className="text-xs font-semibold">
            ความถี่
          </Label>
          <select
            id="rec-freq"
            value={freq}
            onChange={(e) => setFreq(e.target.value)}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            <option value="MONTHLY">ทุกเดือน</option>
            <option value="WEEKLY">ทุกสัปดาห์</option>
            <option value="BIWEEKLY">ทุก 2 สัปดาห์</option>
            <option value="QUARTERLY">ทุกไตรมาส</option>
            <option value="YEARLY">ทุกปี</option>
            <option value="DAILY">ทุกวัน</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-cat" className="text-xs font-semibold">
            หมวดหมู่ (ไม่บังคับ)
          </Label>
          <select
            id="rec-cat"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            <option value="">ไม่ระบุหมวดหมู่</option>
            {filteredCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="mt-2 h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-md hover:bg-emerald-700"
      >
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {initialData?.id ? "บันทึกการแก้ไข" : "บันทึกรายการ"}
      </Button>
    </form>
  )
}
