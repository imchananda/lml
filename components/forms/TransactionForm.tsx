"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { ArrowDownRight, ArrowUpRight, Loader2 } from "lucide-react"

function formatBkkDateInput(date?: Date | string) {
  const d = date ? new Date(date) : new Date()
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d)
}

export function TransactionForm({
  onSuccess,
  initialData,
}: {
  onSuccess?: () => void
  initialData?: any
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [categories, setCategories] = useState<{ id: string; name: string; type: string }[]>([])
  const [type, setType] = useState<"EXPENSE" | "INCOME">(initialData?.type || "EXPENSE")
  const [categoryId, setCategoryId] = useState(initialData?.category?.id || initialData?.categoryId || "")

  const defaultAmount = initialData?.amount || ""
  const defaultName = initialData?.description || ""
  const defaultDate = formatBkkDateInput(initialData?.date)

  useEffect(() => {
    fetch("/api/finance/categories")
      .then((r) => r.json())
      .then((cats: { id: string; name: string; type: string }[]) => {
        if (Array.isArray(cats)) setCategories(cats)
      })
      .catch(() => {})
  }, [])

  const filtered = categories.filter((c) => c.type === type)

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)

    const formData = new FormData(e.currentTarget)
    const amount = Number(formData.get("amount"))
    const name = String(formData.get("name") || "").trim()
    const date = String(formData.get("date") || "")

    try {
      const isEdit = Boolean(initialData?.id)
      const res = await fetch("/api/finance/transactions", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: initialData?.id,
          amount,
          type,
          description: name,
          categoryId: categoryId || undefined,
          date,
        }),
      })

      if (!res.ok) throw new Error("Failed to save")
      toast.success(isEdit ? "อัปเดตรายการสำเร็จ" : "บันทึกรายการสำเร็จ")
      router.refresh()
      if (onSuccess) onSuccess()
    } catch {
      toast.error("บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่")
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
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border p-2.5 text-sm font-semibold transition-all ${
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
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border p-2.5 text-sm font-semibold transition-all ${
            type === "INCOME"
              ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-transparent bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>รายรับ</span>
        </button>
      </div>

      {/* Amount */}
      <div className="space-y-1.5">
        <Label htmlFor="amount" className="text-xs font-semibold">
          จำนวนเงิน (฿)
        </Label>
        <Input
          id="amount"
          name="amount"
          type="number"
          step="0.001"
          min="0"
          required
          defaultValue={defaultAmount}
          placeholder="0.00"
          className="h-12 text-lg font-bold tabular-nums"
        />
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <Label htmlFor="name" className="text-xs font-semibold">
          รายละเอียด
        </Label>
        <Input
          id="name"
          name="name"
          required
          defaultValue={defaultName}
          placeholder="เช่น ค่าอาหารรายเดือน, เงินเดือน"
          className="h-10"
        />
      </div>

      {/* Category & Date aligned evenly */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="category" className="text-xs font-semibold">
            หมวดหมู่
          </Label>
          <select
            id="category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            <option value="">ไม่ระบุหมวดหมู่</option>
            {filtered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="date" className="text-xs font-semibold">
            วันที่
          </Label>
          <Input id="date" name="date" type="date" required defaultValue={defaultDate} className="h-10" />
        </div>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="mt-2 h-11 w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-sm font-bold text-white shadow-md hover:from-emerald-700 hover:to-teal-700"
      >
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {initialData?.id ? "บันทึกการแก้ไข" : "บันทึกรายการ"}
      </Button>
    </form>
  )
}
