"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import {
  Landmark,
  Plus,
  Loader2,
  Edit2,
  Trash2,
  ChevronDown,
  Wallet,
  Calendar,
  Percent,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type DebtPayment = {
  id: string
  amount: number
  date: string
  note?: string | null
}

type DebtItem = {
  id: string
  name: string
  type: string
  totalAmount: number
  currentBalance: number
  interestRate: number
  minimumPayment: number
  dueDate?: number | null
  notes?: string | null
  payments?: DebtPayment[]
}

const debtTypeLabels: Record<string, string> = {
  CREDIT_CARD: "บัตรเครดิต",
  PERSONAL_LOAN: "สินเชื่อส่วนบุคคล",
  MORTGAGE: "สินเชื่อบ้าน",
  CAR_LOAN: "สินเชื่อรถยนต์",
  STUDENT_LOAN: "กยศ./การศึกษา",
  OTHER: "หนี้อื่นๆ",
}

function estimatePayoffMonths(balance: number, annualRatePct: number, monthlyPayment: number): number | null {
  if (balance <= 0) return 0
  if (monthlyPayment <= 0) return null
  const r = annualRatePct / 100 / 12
  if (r <= 0) return Math.ceil(balance / monthlyPayment)
  const monthlyInterest = balance * r
  if (monthlyPayment <= monthlyInterest) return null
  return Math.ceil(-Math.log(1 - (balance * r) / monthlyPayment) / Math.log(1 + r))
}

function parseInterestFromNote(note: string | null | undefined): number {
  if (!note) return 0
  const m = note.match(/ดอกเบี้ย\s*฿?([\d,]+(?:\.\d+)?)/)
  if (!m) return 0
  const val = Number(m[1].replace(/,/g, ""))
  return Number.isFinite(val) && val > 0 ? val : 0
}

function simulatePayoff(
  balance: number,
  annualRatePct: number,
  monthlyPayment: number
): { months: number; totalInterest: number } | null {
  if (balance <= 0) return { months: 0, totalInterest: 0 }
  if (monthlyPayment <= 0) return null
  const r = annualRatePct / 100 / 12
  let bal = balance
  let months = 0
  let totalInterest = 0
  while (bal > 0.01 && months < 600) {
    const interest = bal * r
    if (monthlyPayment <= interest && r > 0) return null
    const principal = Math.min(bal, monthlyPayment - interest)
    totalInterest += interest
    bal -= principal
    months++
  }
  if (bal > 0.01) return null
  return { months, totalInterest: Math.round(totalInterest) }
}

function getDueCountdown(dueDay: number | null | undefined): { label: string; className: string } | null {
  if (!dueDay || dueDay < 1 || dueDay > 31) return null
  const bkkNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Bangkok" }))
  const today = bkkNow.getDate()
  const diff = dueDay - today
  if (diff === 0) {
    return {
      label: "ครบกำหนดวันนี้",
      className: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    }
  }
  if (diff > 0 && diff <= 7) {
    return {
      label: `อีก ${diff} วัน`,
      className: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    }
  }
  if (diff > 7) {
    return {
      label: `อีก ${diff} วัน`,
      className: "bg-muted text-muted-foreground",
    }
  }
  return {
    label: `ผ่านวันที่ ${dueDay} แล้ว`,
    className: "bg-muted/70 text-muted-foreground",
  }
}

export function DebtTrackerCard({ onChanged }: { onChanged?: () => void }) {
  const [debts, setDebts] = useState<DebtItem[]>([])
  const [loading, setLoading] = useState(true)
  const [openAdd, setOpenAdd] = useState(false)
  const [editDebt, setEditDebt] = useState<DebtItem | null>(null)
  const [payDebt, setPayDebt] = useState<DebtItem | null>(null)
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({})
  const [expandedSim, setExpandedSim] = useState<Record<string, boolean>>({})
  const [extraByDebt, setExtraByDebt] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)

  // Pay form state
  const [payAmount, setPayAmount] = useState("")
  const [payNote, setPayNote] = useState("")
  const [logTransaction, setLogTransaction] = useState(true)
  const [applyInterest, setApplyInterest] = useState(true)
  const [customInterest, setCustomInterest] = useState("")

  const fetchDebts = useCallback(async () => {
    try {
      const res = await fetch("/api/finance/debt", { cache: "no-store" })
      if (res.ok) setDebts(await res.json())
    } catch {
      toast.error("โหลดข้อมูลหนี้ไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDebts()
  }, [fetchDebts])

  const handleSaveDebt = async (e: React.FormEvent<HTMLFormElement>, existing?: DebtItem) => {
    e.preventDefault()
    setSaving(true)
    const fd = new FormData(e.currentTarget)
    const payload = {
      ...(existing ? { id: existing.id } : {}),
      name: String(fd.get("name") || "").trim(),
      type: String(fd.get("type") || "OTHER"),
      totalAmount: Number(fd.get("totalAmount") || 0),
      currentBalance: Number(fd.get("currentBalance") || 0),
      interestRate: Number(fd.get("interestRate") || 0),
      minimumPayment: Number(fd.get("minimumPayment") || 0),
      dueDate: fd.get("dueDate") ? Number(fd.get("dueDate")) : null,
      notes: String(fd.get("notes") || "").trim() || null,
    }

    try {
      const res = await fetch("/api/finance/debt", {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error()
      toast.success(existing ? "อัปเดตข้อมูลหนี้แล้ว" : "เพิ่มรายการหนี้แล้ว")
      setOpenAdd(false)
      setEditDebt(null)
      fetchDebts()
      onChanged?.()
    } catch {
      toast.error("บันทึกข้อมูลหนี้ไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payDebt) return
    const amt = Number(payAmount)
    if (!amt || amt <= 0) {
      toast.error("กรุณากรอกยอดชำระที่ถูกต้อง")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/finance/debt", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payDebt.id,
          action: "PAY",
          amount: amt,
          note: payNote.trim() || undefined,
          logTransaction,
          applyInterest,
          customInterest: customInterest.trim() !== "" ? Number(customInterest) : undefined,
        }),
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      const bd = data?.lastBreakdown
      toast.success(
        bd
          ? `ตัดเงินต้น ฿${bd.principalPaid.toLocaleString()} · ดอกเบี้ย ฿${bd.interestPaid.toLocaleString()} (คงเหลือ ฿${bd.nextBalance.toLocaleString()})`
          : "บันทึกการชำระหนี้เรียบร้อยแล้ว"
      )
      setPayDebt(null)
      setPayAmount("")
      setPayNote("")
      setCustomInterest("")
      fetchDebts()
      onChanged?.()
    } catch {
      toast.error("บันทึกการชำระหนี้ไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteDebt = async (id: string) => {
    if (!confirm("ต้องการลบรายการหนี้นี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/finance/debt?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการหนี้แล้ว")
      fetchDebts()
      onChanged?.()
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm("ต้องการลบประวัติการชำระนี้ใช่หรือไม่? (ระบบจะคืนยอดหนี้คงเหลือและลบรายจ่ายที่ผูกไว้อัตโนมัติ)")) return
    try {
      const res = await fetch(`/api/finance/debt?kind=payment&id=${paymentId}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบประวัติการชำระและคืนยอดหนี้เรียบร้อยแล้ว")
      fetchDebts()
      onChanged?.()
    } catch {
      toast.error("ลบประวัติการชำระไม่สำเร็จ")
    }
  }

  const totalRemaining = debts.reduce((s, d) => s + d.currentBalance, 0)

  const DebtFormFields = ({ initial }: { initial?: DebtItem }) => (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="debt-name">ชื่อหนี้</Label>
        <Input
          id="debt-name"
          name="name"
          required
          defaultValue={initial?.name || ""}
          placeholder="เช่น สินเชื่อบ้าน / หนี้ก้อนหลัก"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="debt-total">ยอดหนี้เริ่มต้น (บาท)</Label>
          <Input
            id="debt-total"
            name="totalAmount"
            type="number"
            step="0.001"
            min="1"
            required
            defaultValue={initial?.totalAmount ?? ""}
            placeholder="0"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="debt-balance">ยอดคงเหลือปัจจุบัน (บาท)</Label>
          <Input
            id="debt-balance"
            name="currentBalance"
            type="number"
            step="0.001"
            min="0"
            required
            defaultValue={initial?.currentBalance ?? ""}
            placeholder="0"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <Label htmlFor="debt-rate" className="text-xs">ดอกเบี้ย %/ปี</Label>
          <Input
            id="debt-rate"
            name="interestRate"
            type="number"
            step="0.001"
            min="0"
            defaultValue={initial?.interestRate ?? 0}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="debt-min" className="text-xs">ผ่อน/เดือน</Label>
          <Input
            id="debt-min"
            name="minimumPayment"
            type="number"
            step="0.001"
            min="0"
            defaultValue={initial?.minimumPayment ?? 0}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="debt-due" className="text-xs">ครบกำหนดวันที่</Label>
          <Input
            id="debt-due"
            name="dueDate"
            type="number"
            min="1"
            max="31"
            defaultValue={initial?.dueDate ?? ""}
            placeholder="เช่น 25"
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="debt-type">ประเภทหนี้</Label>
        <select
          id="debt-type"
          name="type"
          defaultValue={initial?.type || "PERSONAL_LOAN"}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {Object.entries(debtTypeLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <Label htmlFor="debt-notes">หมายเหตุ (ไม่บังคับ)</Label>
        <Input
          id="debt-notes"
          name="notes"
          defaultValue={initial?.notes || ""}
          placeholder="รายละเอียดเพิ่มเติม..."
        />
      </div>

      <Button type="submit" disabled={saving} className="w-full bg-rose-600 text-white hover:bg-rose-700">
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {initial ? "บันทึกการแก้ไข" : "เพิ่มรายการหนี้"}
      </Button>
    </div>
  )

  return (
    <Card className="glass-card border-t-4 border-t-rose-500 shadow-sm">
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold sm:text-lg">
            <Landmark className="h-5 w-5 text-rose-500" />
            ติดตามหนี้สิน
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            อัปเดตยอดคงเหลือ บันทึกการชำระ และเชื่อมลงรายจ่ายเดือนนี้ให้อัตโนมัติ
          </CardDescription>
        </div>

        <Dialog open={openAdd} onOpenChange={setOpenAdd}>
          <DialogTrigger
            render={
              <Button size="sm" variant="outline" className="min-h-[40px] border-rose-500/40 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400" />
            }
          >
            <Plus className="mr-1 h-4 w-4" /> เพิ่มหนี้ที่ติดตาม
          </DialogTrigger>
          <DialogContent className="glass-card border-border/60">
            <DialogHeader>
              <DialogTitle>เพิ่มหนี้ที่ต้องการติดตาม</DialogTitle>
              <DialogDescription>กรอกข้อมูลหนี้ก้อนนี้เพื่อติดตามความคืบหน้าการปลดหนี้</DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => handleSaveDebt(e)}>
              <DebtFormFields />
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-rose-500" />
          </div>
        ) : debts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 py-6 text-center text-sm text-muted-foreground">
            ยังไม่มีรายการหนี้ที่ติดตาม กดปุ่ม “เพิ่มหนี้ที่ติดตาม” เพื่อเริ่มอัปเดตยอด
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-rose-500/15 bg-rose-500/5 px-4 py-3">
              <span className="text-xs font-medium text-muted-foreground">ยอดหนี้คงเหลือรวม</span>
              <span className="text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400 sm:text-2xl">
                ฿{totalRemaining.toLocaleString()}
              </span>
            </div>

            <div className="space-y-3">
              {debts.map((debt) => {
                const paidAmount = Math.max(0, debt.totalAmount - debt.currentBalance)
                const progressPct =
                  debt.totalAmount > 0 ? Math.min(100, Math.round((paidAmount / debt.totalAmount) * 100)) : 0
                const estMonths = estimatePayoffMonths(
                  debt.currentBalance,
                  debt.interestRate,
                  debt.minimumPayment
                )
                const payments = debt.payments || []
                const isHistoryOpen = Boolean(expandedHistory[debt.id])
                const isSimOpen = Boolean(expandedSim[debt.id])
                const interestPaidSoFar = Math.round(
                  payments.reduce((s, p) => s + parseInterestFromNote(p.note), 0) * 100
                ) / 100
                const baseSim = simulatePayoff(debt.currentBalance, debt.interestRate, debt.minimumPayment)
                const extraAmt = extraByDebt[debt.id] ?? 1000
                const extraSim = simulatePayoff(
                  debt.currentBalance,
                  debt.interestRate,
                  debt.minimumPayment + Math.max(0, extraAmt)
                )
                const monthsSaved = baseSim && extraSim ? Math.max(0, baseSim.months - extraSim.months) : 0
                const interestSaved =
                  baseSim && extraSim ? Math.max(0, baseSim.totalInterest - extraSim.totalInterest) : 0
                const dueStatus = getDueCountdown(debt.dueDate)

                return (
                  <div
                    key={debt.id}
                    className="overflow-hidden rounded-2xl border border-border/60 bg-background/80 p-3.5 sm:p-4 space-y-2.5"
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-bold text-foreground sm:text-base">{debt.name}</h4>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            {debtTypeLabels[debt.type] || debt.type}
                          </span>
                          {dueStatus && (
                            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", dueStatus.className)}>
                              {dueStatus.label}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Percent className="h-3 w-3" /> ดอกเบี้ย {debt.interestRate}%/ปี
                          </span>
                          {debt.minimumPayment > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Wallet className="h-3 w-3" /> ผ่อน ฿{debt.minimumPayment.toLocaleString()}/เดือน
                            </span>
                          )}
                          {debt.dueDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> ทุกวันที่ {debt.dueDate}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <Button
                          size="sm"
                          className="h-9 bg-rose-600 text-white hover:bg-rose-700"
                          onClick={() => {
                            setPayDebt(debt)
                            setPayAmount(debt.minimumPayment > 0 ? String(debt.minimumPayment) : "")
                            setPayNote("")
                            setLogTransaction(true)
                            const estInt = Math.round(debt.currentBalance * (debt.interestRate / 100 / 12) * 100) / 100
                            setApplyInterest(debt.interestRate > 0)
                            setCustomInterest(debt.interestRate > 0 ? String(estInt) : "0")
                          }}
                        >
                          บันทึกการจ่าย
                        </Button>
                        <button
                          type="button"
                          aria-label="แก้ไข"
                          onClick={() => setEditDebt(debt)}
                          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-blue-500"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="ลบ"
                          onClick={() => handleDeleteDebt(debt.id)}
                          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          จ่ายไปแล้ว <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">฿{paidAmount.toLocaleString()}</strong> / ฿{debt.totalAmount.toLocaleString()} ({progressPct}%)
                        </span>
                        <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                          คงเหลือ ฿{debt.currentBalance.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      {baseSim !== null && debt.currentBalance > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          <span>
                            คาดว่าหมดใน <strong className="text-foreground">{baseSim.months} เดือน</strong>
                          </span>
                          {interestPaidSoFar > 0 && (
                            <span>
                              ดอกเบี้ยจ่ายแล้ว <strong className="text-amber-600 dark:text-amber-400">฿{interestPaidSoFar.toLocaleString()}</strong>
                            </span>
                          )}
                          {baseSim.totalInterest > 0 && (
                            <span>
                              ดอกเบี้ยคงเหลือโดยประมาณ <strong className="text-rose-600 dark:text-rose-400">฿{baseSim.totalInterest.toLocaleString()}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* History & Extra Payment Simulator toggles */}
                    <div className="border-t border-border/50 pt-2 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistory((prev) => ({ ...prev, [debt.id]: !prev[debt.id] }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
                        >
                          <span>ประวัติการชำระ ({payments.length})</span>
                          <ChevronDown
                            className={cn("h-3.5 w-3.5 transition-transform", isHistoryOpen && "rotate-180")}
                          />
                        </button>

                        {debt.currentBalance > 0 && debt.minimumPayment > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSim((prev) => ({ ...prev, [debt.id]: !prev[debt.id] }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 transition hover:text-emerald-700 dark:text-emerald-400"
                          >
                            <span>จำลองโปะเพิ่ม</span>
                            <ChevronDown
                              className={cn("h-3.5 w-3.5 transition-transform", isSimOpen && "rotate-180")}
                            />
                          </button>
                        )}
                      </div>

                      {isSimOpen && debt.currentBalance > 0 && (
                        <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-muted-foreground">โปะเพิ่ม/เดือน:</span>
                            {[500, 1000, 2000, 5000].map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setExtraByDebt((prev) => ({ ...prev, [debt.id]: amt }))}
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums transition",
                                  extraAmt === amt
                                    ? "bg-emerald-600 text-white"
                                    : "bg-background text-muted-foreground hover:text-foreground"
                                )}
                              >
                                +฿{amt.toLocaleString()}
                              </button>
                            ))}
                          </div>
                          {extraSim ? (
                            <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
                              <div className="rounded-lg bg-background/80 p-2">
                                <p className="text-[10px] text-muted-foreground">ปิดเร็วขึ้น</p>
                                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                  {monthsSaved} เดือน
                                </p>
                                <p className="text-[10px] text-muted-foreground">(เหลือ {extraSim.months} เดือน)</p>
                              </div>
                              <div className="rounded-lg bg-background/80 p-2">
                                <p className="text-[10px] text-muted-foreground">ประหยัดดอกเบี้ย</p>
                                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                  ฿{interestSaved.toLocaleString()}
                                </p>
                                <p className="text-[10px] text-muted-foreground">รวมจ่าย ฿{(debt.minimumPayment + extraAmt).toLocaleString()}/ด.</p>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-amber-600">ยอดจ่ายยังไม่พอตัดดอกเบี้ย กรุณาเพิ่มยอดโปะ</p>
                          )}
                        </div>
                      )}

                      {isHistoryOpen && (
                        <div className="mt-2 space-y-1.5">
                          {payments.length === 0 ? (
                            <p className="text-xs text-muted-foreground">ยังไม่มีประวัติการชำระ</p>
                          ) : (
                            payments.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-foreground">{p.note || "ชำระหนี้"}</p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {new Date(p.date).toLocaleDateString("th-TH")}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                    -฿{p.amount.toLocaleString()}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="ลบประวัติการชำระ"
                                    onClick={() => handleDeletePayment(p.id)}
                                    className="rounded-lg p-1 text-muted-foreground transition hover:bg-background hover:text-rose-500"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </CardContent>

      {/* Edit Debt Dialog */}
      <Dialog open={!!editDebt} onOpenChange={(val) => !val && setEditDebt(null)}>
        <DialogContent className="glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>แก้ไขข้อมูลหนี้</DialogTitle>
          </DialogHeader>
          {editDebt && (
            <form key={editDebt.id} onSubmit={(e) => handleSaveDebt(e, editDebt)}>
              <DebtFormFields initial={editDebt} />
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={!!payDebt} onOpenChange={(val) => !val && setPayDebt(null)}>
        <DialogContent className="glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>บันทึกการชำระหนี้</DialogTitle>
            <DialogDescription>
              {payDebt ? `${payDebt.name} · คงเหลือ ฿${payDebt.currentBalance.toLocaleString()}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="pay-amount">จำนวนเงินที่จ่ายรวม (บาท)</Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.001"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="0"
              />
            </div>

            {payDebt && (() => {
              const totalPay = Number(payAmount) || 0
              const autoInt = Math.round(payDebt.currentBalance * (payDebt.interestRate / 100 / 12) * 100) / 100
              const intUsed = applyInterest
                ? Math.min(totalPay, customInterest.trim() !== "" ? Math.max(0, Number(customInterest) || 0) : autoInt)
                : 0
              const prinUsed = Math.round(Math.max(0, totalPay - intUsed) * 100) / 100
              const nextBal = Math.round(Math.max(0, payDebt.currentBalance - prinUsed) * 100) / 100

              return (
                <div className="space-y-2 rounded-xl border border-border/60 bg-muted/40 p-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
                    <input
                      type="checkbox"
                      checked={applyInterest}
                      onChange={(e) => setApplyInterest(e.target.checked)}
                      className="h-4 w-4 accent-rose-600"
                    />
                    <span>คิดดอกเบี้ยลดต้นลดดอก ({payDebt.interestRate}%/ปี)</span>
                  </label>

                  {applyInterest && (
                    <div className="space-y-1">
                      <Label htmlFor="pay-interest" className="text-[11px] text-muted-foreground">
                        ดอกเบี้ยรอบนี้ (คำนวณอัตโนมัติ ฿{autoInt.toLocaleString()} — ปรับตามใบแจ้งหนี้ได้)
                      </Label>
                      <Input
                        id="pay-interest"
                        type="number"
                        step="0.001"
                        min="0"
                        value={customInterest}
                        onChange={(e) => setCustomInterest(e.target.value)}
                        className="h-9 bg-background text-xs tabular-nums"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 border-t border-border/50 pt-2 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">ดอกเบี้ย</p>
                      <p className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        ฿{intUsed.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">ตัดเงินต้น</p>
                      <p className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        ฿{prinUsed.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">คงเหลือใหม่</p>
                      <p className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                        ฿{nextBal.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })()}
            <div className="space-y-1">
              <Label htmlFor="pay-note">หมายเหตุ (ไม่บังคับ)</Label>
              <Input
                id="pay-note"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="เช่น จ่ายงวดเดือน ธ.ค."
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/50 bg-muted/40 p-3 text-xs">
              <input
                type="checkbox"
                checked={logTransaction}
                onChange={(e) => setLogTransaction(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span>บันทึกลงรายการรายจ่ายเดือนนี้ให้อัตโนมัติด้วย</span>
            </label>
            <Button type="submit" disabled={saving} className="w-full bg-emerald-600 text-white hover:bg-emerald-700">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              ยืนยันการชำระหนี้
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
