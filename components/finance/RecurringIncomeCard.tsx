"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ArrowUpRight, Plus, Edit2, Trash2, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { RecurringForm } from "@/components/forms/RecurringForm"

type RecurringItem = {
  id: string
  name: string
  amount: number
  type: string
  frequency: string
  dayOfMonth: number | null
  category?: { id: string; name: string; color: string } | null
}

const frequencyLabels: Record<string, string> = {
  DAILY: "ทุกวัน",
  WEEKLY: "ทุกสัปดาห์",
  BIWEEKLY: "ทุก 2 สัปดาห์",
  MONTHLY: "ทุกเดือน",
  QUARTERLY: "ทุกไตรมาส",
  YEARLY: "ทุกปี",
}

export function RecurringIncomeCard({ onChanged }: { onChanged?: () => void }) {
  const [items, setItems] = useState<RecurringItem[]>([])
  const [loading, setLoading] = useState(true)
  const [openAdd, setOpenAdd] = useState(false)
  const [editItem, setEditItem] = useState<RecurringItem | null>(null)

  const fetchIncomes = useCallback(async () => {
    try {
      const res = await fetch("/api/finance/recurring")
      if (res.ok) {
        const all: RecurringItem[] = await res.json()
        setItems(all.filter((r) => r.type === "INCOME"))
      }
    } catch {
      toast.error("โหลดรายการรายได้ประจำไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchIncomes()
  }, [fetchIncomes])

  const handleChanged = () => {
    fetchIncomes()
    onChanged?.()
  }

  const deleteItem = async (id: string) => {
    if (!confirm("ต้องการลบรายการรายได้ประจำนี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/finance/recurring?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการรายได้ประจำแล้ว")
      handleChanged()
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  const totalMonthlyIncome = items
    .filter((i) => i.frequency === "MONTHLY")
    .reduce((acc, curr) => acc + curr.amount, 0)

  return (
    <Card className="glass-card border-t-4 border-t-emerald-500 shadow-sm">
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold sm:text-lg">
            <ArrowUpRight className="h-5 w-5 text-emerald-500" />
            รายได้ประจำ (Recurring Income)
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            เงินเดือน, รายได้เสริม, ค่าเช่า ที่ได้รับเป็นประจำ
          </CardDescription>
        </div>

        <Dialog open={openAdd} onOpenChange={setOpenAdd}>
          <DialogTrigger
            render={
              <Button size="sm" className="min-h-[40px] w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" />
            }
          >
            <Plus className="mr-1 h-4 w-4" /> เพิ่มรายได้
          </DialogTrigger>
          <DialogContent className="glass-card">
            <DialogHeader>
              <DialogTitle>เพิ่มรายได้ประจำ</DialogTitle>
            </DialogHeader>
            <RecurringForm
              defaultType="INCOME"
              onSuccess={() => {
                setOpenAdd(false)
                handleChanged()
                toast.success("เพิ่มรายได้ประจำแล้ว")
              }}
            />
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-emerald-500/15 bg-emerald-500/5 px-4 py-3">
          <span className="text-xs font-medium text-muted-foreground">รวมรายได้ประจำต่อเดือน</span>
          <span className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-2xl">
            ฿{totalMonthlyIncome.toLocaleString()}
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 py-6 text-center text-sm text-muted-foreground">
            ยังไม่มีข้อมูลรายได้ประจำ
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/15 bg-background/70 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{frequencyLabels[item.frequency] || item.frequency}</span>
                    {item.dayOfMonth ? <span>(วันที่ {item.dayOfMonth})</span> : null}
                    {item.category && (
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: `${item.category.color}20`,
                          color: item.category.color,
                        }}
                      >
                        {item.category.name}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <span className="mr-1 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    ฿{item.amount.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    aria-label="แก้ไข"
                    onClick={() => setEditItem(item)}
                    className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-blue-500"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="ลบ"
                    onClick={() => deleteItem(item.id)}
                    className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={!!editItem} onOpenChange={(val) => !val && setEditItem(null)}>
        <DialogContent className="glass-card">
          <DialogHeader>
            <DialogTitle>แก้ไขรายได้ประจำ</DialogTitle>
          </DialogHeader>
          {editItem && (
            <RecurringForm
              initialData={editItem}
              onSuccess={() => {
                setEditItem(null)
                handleChanged()
                toast.success("อัปเดตรายได้ประจำแล้ว")
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
