"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { PiggyBank, Plus, Loader2, ArrowUpRight, ArrowDownRight, Edit2, Trash2, CheckCircle2, Target, Calendar, History } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"

type SavingTransaction = { id: string; amount: number; type: "DEPOSIT" | "WITHDRAW"; date: string; note: string }

type SavingPot = {
  id: string
  name: string
  targetAmount: number
  savedAmount: number
  term: "SHORT" | "MEDIUM" | "LONG"
  targetDate: string | null
  icon: string | null
  color: string
  autoSaveAmount: number | null
  transactions: SavingTransaction[]
}

function calcMonthlyNeeded(remaining: number, targetDateStr: string | null): number | null {
  if (remaining <= 0 || !targetDateStr) return null
  const now = new Date()
  const target = new Date(targetDateStr)
  const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth())
  if (months <= 0) return remaining
  return Math.ceil(remaining / months)
}

export default function SavingsPage() {
  const [pots, setPots] = useState<SavingPot[]>([])
  const [loading, setLoading] = useState(true)
  const [formLoading, setFormLoading] = useState(false)

  // Dialog States
  const [openNew, setOpenNew] = useState(false)
  const [editPot, setEditPot] = useState<SavingPot | null>(null)

  // Transaction Action States
  const [activePot, setActivePot] = useState<SavingPot | null>(null)
  const [actionType, setActionType] = useState<"DEPOSIT" | "WITHDRAW" | null>(null)
  const [logTransaction, setLogTransaction] = useState(true)

  // Drill-down State
  const [drillDownPot, setDrillDownPot] = useState<SavingPot | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/finance/saving-pots", { cache: "no-store" })
      if (res.ok) setPots(await res.json())
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const totalSaved = pots.reduce((acc, p) => acc + p.savedAmount, 0)
  const totalTarget = pots.reduce((acc, p) => acc + p.targetAmount, 0)
  const totalPct = totalTarget > 0 ? Math.min((totalSaved / totalTarget) * 100, 100) : 0
  const totalRemaining = Math.max(0, totalTarget - totalSaved)

  const handlePotSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormLoading(true)
    const fd = new FormData(e.currentTarget)

    try {
      const rawSaved = fd.get("savedAmount")
      const payload = {
        id: editPot?.id,
        name: fd.get("name"),
        targetAmount: Number(fd.get("targetAmount")),
        savedAmount: rawSaved !== null && String(rawSaved).trim() !== "" ? Number(rawSaved) : 0,
        term: fd.get("term"),
        targetDate: fd.get("targetDate") || null,
        color: fd.get("color") || "#10b981",
      }

      const res = await fetch("/api/finance/saving-pots", {
        method: editPot ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error()

      toast.success(editPot ? "อัปเดตกระปุกสำเร็จ!" : "สร้างกระปุกออมเงินสำเร็จ!")
      setOpenNew(false)
      setEditPot(null)
      fetchData()
    } catch {
      toast.error("บันทึกกระปุกไม่สำเร็จ")
    }
    setFormLoading(false)
  }

  const handleDeletePot = async (id: string) => {
    if (!confirm("คุณแน่ใจหรือไม่ว่าต้องการลบกระปุกนี้? (ระบบจะซ่อนกระปุกนี้ แต่ประวัติการฝากถอนยังอยู่)")) return
    try {
      const res = await fetch(`/api/finance/saving-pots?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบกระปุกสำเร็จ")
      fetchData()
    } catch {
      toast.error("ลบกระปุกไม่สำเร็จ")
    }
  }

  const handleTransactionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activePot || !actionType) return
    setFormLoading(true)
    const fd = new FormData(e.currentTarget)

    try {
      const res = await fetch("/api/finance/saving-pots/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          potId: activePot.id,
          amount: Number(fd.get("amount")),
          type: actionType,
          date: new Date(fd.get("date") as string).toISOString(),
          note: fd.get("note"),
          logTransaction,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(actionType === "DEPOSIT" ? "ฝากเงินสำเร็จ!" : "ถอนเงินสำเร็จ!")
      setActivePot(null)
      setActionType(null)
      setLogTransaction(true)

      fetchData().then(() => {
        if (drillDownPot) {
          fetch("/api/finance/saving-pots", { cache: "no-store" })
            .then((r) => r.json())
            .then((data) => {
              const updated = data.find((p: SavingPot) => p.id === drillDownPot.id)
              if (updated) setDrillDownPot(updated)
            })
        }
      })
    } catch {
      toast.error("บันทึกรายการไม่สำเร็จ")
    }
    setFormLoading(false)
  }

  const handleDeleteTx = async (txId: string) => {
    if (!confirm("ยืนยันลบรายการนี้? (ยอดเงินและรายการที่ผูกจะถูกคืนให้อัตโนมัติ)")) return
    try {
      const res = await fetch(`/api/finance/saving-pots/transactions?id=${txId}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการสำเร็จ")
      fetchData().then(() => {
        if (drillDownPot) {
          fetch("/api/finance/saving-pots", { cache: "no-store" })
            .then((r) => r.json())
            .then((data) => {
              const updated = data.find((p: SavingPot) => p.id === drillDownPot.id)
              if (updated) setDrillDownPot(updated)
            })
        }
      })
    } catch {
      toast.error("ลบรายการไม่สำเร็จ")
    }
  }

  const colors = ["#10b981", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#f43f5e", "#f59e0b"]

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header (1 row on mobile) */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <PiggyBank className="h-5 w-5 shrink-0 text-emerald-500 sm:h-6 sm:w-6" />
            <span className="truncate">เงินออม</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            จัดการกระปุกออมเงินและเชื่อมโยงกับรายรับ-รายจ่ายอัตโนมัติ
          </p>
        </div>

        <Dialog open={openNew} onOpenChange={(val) => { setOpenNew(val); if (!val) setEditPot(null) }}>
          <DialogTrigger
            render={
              <Button size="sm" className="h-9 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm" />
            }
          >
            <Plus className="mr-1 h-4 w-4" />
            <span className="sm:hidden">เพิ่ม</span>
            <span className="hidden sm:inline">สร้างกระปุกใหม่</span>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
            <DialogHeader>
              <DialogTitle>{editPot ? "แก้ไขกระปุก" : "สร้างกระปุกออมเงิน"}</DialogTitle>
              <DialogDescription>ตั้งเป้าหมายและยอดเงินปัจจุบันที่มีอยู่แล้ว</DialogDescription>
            </DialogHeader>
            <form key={editPot?.id ?? "new"} onSubmit={handlePotSubmit} className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label>ชื่อเป้าหมาย</Label>
                <Input name="name" required defaultValue={editPot?.name || ""} placeholder="เช่น เงินสำรองฉุกเฉิน, ทริปญี่ปุ่น" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>ยอดเป้าหมาย (฿)</Label>
                  <Input name="targetAmount" type="number" step="0.001" required defaultValue={editPot?.targetAmount ?? ""} min="1" placeholder="50000" />
                </div>
                <div className="space-y-1.5">
                  <Label>ยอดเงินปัจจุบัน (฿)</Label>
                  <Input name="savedAmount" type="number" step="0.001" min="0" defaultValue={editPot?.savedAmount ?? 0} placeholder="0" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="saving-pot-term">ระยะเวลา</Label>
                <select
                  id="saving-pot-term"
                  name="term"
                  defaultValue={editPot?.term || "SHORT"}
                  className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                >
                  <option value="SHORT">ระยะสั้น (&lt; 1 ปี)</option>
                  <option value="MEDIUM">ระยะกลาง (1-3 ปี)</option>
                  <option value="LONG">ระยะยาว (&gt; 3 ปี)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>สีประจำกระปุก</Label>
                <div className="flex gap-2">
                  {colors.map((c) => (
                    <label key={c} className="cursor-pointer">
                      <input type="radio" name="color" value={c} defaultChecked={(editPot?.color || "#10b981") === c} className="peer sr-only" />
                      <div className="h-7 w-7 rounded-full border-2 border-transparent peer-checked:border-white peer-checked:ring-2 ring-emerald-500 transition-all shadow-sm" style={{ backgroundColor: c }} />
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>วันที่ต้องการถึงเป้าหมาย (ไม่บังคับ)</Label>
                <Input name="targetDate" type="date" defaultValue={editPot?.targetDate ? new Date(editPot.targetDate).toISOString().split("T")[0] : ""} />
              </div>
              <Button type="submit" disabled={formLoading} className="h-11 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
                {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editPot ? "บันทึกการแก้ไข" : "สร้างกระปุก"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
        </div>
      ) : (
        <>
          {pots.length > 0 && (
            <Card className="glass-card border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 to-teal-500/5 shadow-sm">
              <CardContent className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">เงินออมรวมทั้งหมด</p>
                    <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-3xl">
                      ฿{totalSaved.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground tabular-nums">
                    <p>เป้าหมายรวม ฿{totalTarget.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
                    <p className="font-semibold text-foreground">
                      {totalRemaining > 0 ? `เหลืออีก ฿${totalRemaining.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "ครบเป้าหมายแล้ว 🎉"}
                    </p>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary/60">
                  <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${totalPct}%` }} />
                </div>
                <p className="text-right text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {totalPct.toFixed(1)}%
                </p>
              </CardContent>
            </Card>
          )}

          {pots.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center text-muted-foreground">
              <PiggyBank className="mb-3 h-14 w-14 text-muted-foreground/50" />
              <p className="text-sm">ยังไม่มีกระปุกออมเงิน เริ่มสร้างเป้าหมายแรกของคุณได้เลย</p>
              <Button size="sm" className="mt-4 bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setOpenNew(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> สร้างกระปุกแรก
              </Button>
            </div>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {pots.map((p) => {
                const pct = p.targetAmount > 0 ? Math.min((p.savedAmount / p.targetAmount) * 100, 100) : 0
                const isComplete = p.targetAmount > 0 && p.savedAmount >= p.targetAmount
                const remaining = Math.max(0, p.targetAmount - p.savedAmount)
                const monthlyNeeded = calcMonthlyNeeded(remaining, p.targetDate)

                return (
                  <Card key={p.id} className="glass-card relative overflow-hidden shadow-sm">
                    <div className="absolute left-0 top-0 h-full w-1" style={{ backgroundColor: p.color }} />
                    <CardContent className="space-y-2.5 px-3.5 py-3 pl-4">
                      {/* Row 1: Name + Amount */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-foreground">{p.name}</p>
                            {isComplete && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                          </div>
                          <p className="text-[10px] text-muted-foreground tabular-nums">
                            เป้า ฿{p.targetAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })} · {pct.toFixed(1)}%
                            {p.targetDate ? ` · ${new Date(p.targetDate).toLocaleDateString("th-TH", { month: "short", year: "2-digit" })}` : ""}
                          </p>
                        </div>
                        <p className="shrink-0 text-base font-bold tabular-nums" style={{ color: p.color }}>
                          ฿{p.savedAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </p>
                      </div>

                      {/* Progress bar */}
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/60">
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: p.color }} />
                      </div>

                      {monthlyNeeded !== null && (
                        <p className="flex items-center gap-1 text-[10px] text-muted-foreground tabular-nums">
                          <Calendar className="h-3 w-3 shrink-0" />
                          ควรออมเพิ่มประมาณ <strong className="text-foreground">฿{monthlyNeeded.toLocaleString()}/เดือน</strong>
                        </p>
                      )}

                      {/* Row 2: Actions */}
                      <div className="flex items-center justify-between gap-1.5 border-t border-border/40 pt-2">
                        <button
                          type="button"
                          onClick={() => setDrillDownPot(p)}
                          className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground transition hover:text-foreground"
                        >
                          <History className="h-3 w-3" /> ประวัติ
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setActivePot(p); setActionType("DEPOSIT"); setLogTransaction(true) }}
                            className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/12 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            <ArrowUpRight className="h-3 w-3" /> ฝาก
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActivePot(p); setActionType("WITHDRAW"); setLogTransaction(true) }}
                            className="inline-flex items-center gap-0.5 rounded-md bg-rose-500/12 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            <ArrowDownRight className="h-3 w-3" /> ถอน
                          </button>
                          <button
                            type="button"
                            aria-label="แก้ไข"
                            onClick={() => { setEditPot(p); setOpenNew(true) }}
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-amber-500"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="ลบ"
                            onClick={() => handleDeletePot(p.id)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Deposit / Withdraw Dialog */}
      <Dialog open={!!activePot && !!actionType} onOpenChange={(val) => { if (!val) { setActivePot(null); setActionType(null) } }}>
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle className={`flex items-center gap-2 ${actionType === "DEPOSIT" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
              {actionType === "DEPOSIT" ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownRight className="h-5 w-5" />}
              {actionType === "DEPOSIT" ? "ฝากเงินเข้ากระปุก" : "ถอนเงินจากกระปุก"}
            </DialogTitle>
            <DialogDescription>
              {activePot?.name} (ปัจจุบันมี ฿{activePot?.savedAmount.toLocaleString()})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTransactionSubmit} className="space-y-3 pt-2">
            <div className="space-y-1.5">
              <Label>จำนวนเงิน (฿)</Label>
              <Input name="amount" type="number" step="0.001" required placeholder="0.00" min="0.001" max={actionType === "WITHDRAW" ? activePot?.savedAmount : undefined} />
              {actionType === "WITHDRAW" && (
                <p className="text-xs text-rose-500">ถอนได้สูงสุด ฿{activePot?.savedAmount.toLocaleString()}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>วันที่</Label>
              <Input name="date" type="date" required defaultValue={new Date().toISOString().split("T")[0]} />
            </div>
            <div className="space-y-1.5">
              <Label>หมายเหตุ (ไม่บังคับ)</Label>
              <Input name="note" placeholder="เช่น โบนัสออก, ถอนไปจ่ายค่าโรงแรม..." />
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/50 bg-muted/40 p-3 text-xs">
              <input
                type="checkbox"
                checked={logTransaction}
                onChange={(e) => setLogTransaction(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                {actionType === "DEPOSIT"
                  ? "บันทึกลงรายการรายจ่ายเดือนนี้ให้อัตโนมัติด้วย"
                  : "บันทึกลงรายการรายรับเดือนนี้ให้อัตโนมัติด้วย"}
              </span>
            </label>
            <Button
              type="submit"
              disabled={formLoading}
              className={`h-11 w-full rounded-xl text-white ${actionType === "DEPOSIT" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}
            >
              {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              ยืนยันการ{actionType === "DEPOSIT" ? "ฝาก" : "ถอน"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Drill-down History Dialog */}
      <Dialog open={!!drillDownPot} onOpenChange={(val) => !val && setDrillDownPot(null)}>
        <DialogContent className="sm:max-w-[500px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Target className="h-5 w-5" style={{ color: drillDownPot?.color }} />
              ประวัติฝาก-ถอน: {drillDownPot?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2 max-h-[380px] space-y-2 overflow-y-auto pr-1">
            {!drillDownPot?.transactions || drillDownPot.transactions.length === 0 ? (
              <div className="rounded-xl bg-secondary/20 p-6 text-center text-xs text-muted-foreground">
                ยังไม่มีประวัติการฝากถอน
              </div>
            ) : (
              drillDownPot.transactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/70 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className={`shrink-0 rounded-full p-1.5 ${tx.type === "DEPOSIT" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/15 text-rose-600 dark:text-rose-400"}`}>
                      {tx.type === "DEPOSIT" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{tx.note || (tx.type === "DEPOSIT" ? "ฝากเงิน" : "ถอนเงิน")}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(tx.date).toLocaleDateString("th-TH")}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className={`font-bold tabular-nums ${tx.type === "DEPOSIT" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      {tx.type === "DEPOSIT" ? "+" : "-"}฿{tx.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      aria-label="ลบประวัติ"
                      onClick={() => handleDeleteTx(tx.id)}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
