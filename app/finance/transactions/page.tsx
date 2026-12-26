"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { TransactionForm } from "@/components/forms/TransactionForm"
import { RecurringForm } from "@/components/forms/RecurringForm"
import Link from "next/link"
import {
  Plus,
  Trash2,
  Edit2,
  Loader2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  ListChecks,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Settings2,
  PiggyBank,
  TrendingUp,
  Landmark,
  Link2,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type SubItem = {
  id: string
  title: string
  amount: number
  date: string
  note?: string | null
}

type Tx = {
  id: string
  date: string
  description: string
  note?: string | null
  amount: number
  type: "INCOME" | "EXPENSE" | string
  isSettled?: boolean
  recurringId?: string | null
  linkedPotId?: string | null
  linkedDebtId?: string | null
  linkedSavingTxId?: string | null
  linkedDebtPaymentId?: string | null
  category?: { id: string; name: string; color: string } | null
  subItems?: SubItem[]
}

type DebtLite = {
  id: string
  name: string
  currentBalance: number
  totalAmount: number
}

type TemplateItem = {
  id: string
  name: string
  amount: number
  type: string
  frequency: string
  dayOfMonth: number | null
  category?: { id: string; name: string; color: string } | null
}

type SavingPotLite = {
  id: string
  name: string
  savedAmount: number
  targetAmount: number
}

type InvestmentLite = {
  id: string
  name: string
  ticker: string | null
  costBasis: number
  quantity: number
  currentPrice: number | null
}

function parseClientNoteTag(note: string | null | undefined, tag: "invId" | "invTx"): string | null {
  if (!note) return null
  const m = note.match(new RegExp(`\\[${tag}:([^\\]]+)\\]`))
  return m ? m[1].trim() : null
}

function detectLinkKind(tx: Tx): "savings" | "investment" | "debt" | null {
  const text = `${tx.description || ""} ${tx.category?.name || ""}`.toLowerCase()
  if (/(ออม|กระปุก|saving|เงินเก็บ|ฝาก)/.test(text)) return "savings"
  if (/(ลงทุน|กองทุน|หุ้น|etf|rmf|ssf|thaiesg|dca|crypto|ทอง|invest)/.test(text)) return "investment"
  if (/(หนี้|ผ่อน|ชำระ|กู้|บัตรเครดิต|สินเชื่อ|debt)/.test(text)) return "debt"
  return null
}

const THAI_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
]

function todayInputDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export default function TransactionsPage() {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [open, setOpen] = useState(false)
  const [txs, setTxs] = useState<Tx[]>([])
  const [loading, setLoading] = useState(true)
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all")
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "settled">("all")
  const [editTx, setEditTx] = useState<Tx | null>(null)

  // Expanded droplist state per transaction ID
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  // Quick-add sub-item draft per transaction ID
  const [subDrafts, setSubDrafts] = useState<Record<string, { title: string; amount: string; date: string }>>({})
  const [submittingId, setSubmittingId] = useState<string | null>(null)

  // Standard monthly template state
  const [applyingTemplate, setApplyingTemplate] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [openAddTemplate, setOpenAddTemplate] = useState(false)
  const [editTemplate, setEditTemplate] = useState<TemplateItem | null>(null)

  // 2-way Atomic Link state (Savings / Debt / Investment)
  const [savingPots, setSavingPots] = useState<SavingPotLite[]>([])
  const [debts, setDebts] = useState<DebtLite[]>([])
  const [investments, setInvestments] = useState<InvestmentLite[]>([])
  const [linkTx, setLinkTx] = useState<Tx | null>(null)
  const [savingLink, setSavingLink] = useState(false)
  const [invConfirmTx, setInvConfirmTx] = useState<Tx | null>(null)
  const [invBuyPrice, setInvBuyPrice] = useState("")
  const [invBuyQty, setInvBuyQty] = useState("")
  const [invBuyFee, setInvBuyFee] = useState("0")
  const [invBuySaving, setInvBuySaving] = useState(false)

  const fetchTxs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/finance/transactions?month=${month}&year=${year}`, { cache: "no-store" })
      if (res.ok) {
        setTxs(await res.json())
      } else {
        toast.error("โหลดรายการไม่สำเร็จ")
      }
    } catch {
      toast.error("เกิดข้อผิดพลาดในการเชื่อมต่อ")
    } finally {
      setLoading(false)
    }
  }, [month, year])

  const fetchLinkTargets = useCallback(async () => {
    try {
      const [potRes, debtRes, invRes] = await Promise.all([
        fetch("/api/finance/saving-pots", { cache: "no-store" }),
        fetch("/api/finance/debt", { cache: "no-store" }),
        fetch("/api/finance/investments", { cache: "no-store" }),
      ])
      if (potRes.ok) setSavingPots(await potRes.json())
      if (debtRes.ok) setDebts(await debtRes.json())
      if (invRes.ok) setInvestments(await invRes.json())
    } catch {}
  }, [])

  useEffect(() => {
    fetchTxs()
    fetchLinkTargets()
  }, [fetchTxs, fetchLinkTargets])

  const fetchTemplates = useCallback(async () => {
    setLoadingTemplates(true)
    try {
      const res = await fetch("/api/finance/recurring")
      if (res.ok) {
        setTemplates(await res.json())
      }
    } catch {
      toast.error("โหลดรายการมาตรฐานไม่สำเร็จ")
    } finally {
      setLoadingTemplates(false)
    }
  }, [])

  useEffect(() => {
    if (templateOpen) {
      fetchTemplates()
    }
  }, [templateOpen, fetchTemplates])

  const applyStandardTemplate = async () => {
    setApplyingTemplate(true)
    try {
      const res = await fetch("/api/finance/transactions/apply-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year }),
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setTxs(data.transactions || [])
      if (data.totalTemplates === 0) {
        toast.info("ยังไม่มีรายการมาตรฐาน กรุณาเพิ่มในปุ่ม “จัดการมาตรฐาน”")
      } else if (data.addedCount > 0) {
        toast.success(`ดึงรายการมาตรฐานเพิ่ม ${data.addedCount} รายการแล้ว (แก้ไขเฉพาะเดือนนี้ได้อิสระ)`)
      } else {
        toast.info("รายการมาตรฐานของเดือนนี้มีครบแล้ว")
      }
    } catch {
      toast.error("ดึงรายการมาตรฐานไม่สำเร็จ")
    } finally {
      setApplyingTemplate(false)
    }
  }

  const deleteTemplate = async (id: string) => {
    if (!confirm("ต้องการลบรายการมาตรฐานนี้ใช่หรือไม่? (รายการที่เคยสร้างในเดือนก่อนๆ จะไม่ถูกลบ)")) return
    try {
      const res = await fetch(`/api/finance/recurring?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการมาตรฐานแล้ว")
      fetchTemplates()
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  const saveLink = async (payload: {
    linkedPotId: string | null
    linkedDebtId: string | null
    linkedInvestmentId?: string | null
  }) => {
    if (!linkTx) return
    setSavingLink(true)
    try {
      const res = await fetch("/api/finance/transactions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: linkTx.id, ...payload }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "ผูกข้อมูลไม่สำเร็จ")
        return
      }
      const { syncAction, syncDetail, syncReason, ...record } = data
      setTxs((prev) => prev.map((t) => (t.id === linkTx.id ? record : t)))
      setLinkTx(null)
      if (syncAction === "DEBT_PAID") {
        toast.success(
          syncDetail
            ? `ผูกและตัดยอด ${syncDetail.debtName || "หนี้"} แล้ว · ต้น ฿${Number(syncDetail.principalPaid ?? 0).toLocaleString()} / ดอก ฿${Number(syncDetail.interestPaid ?? 0).toLocaleString()} (คงเหลือ ฿${Number(syncDetail.nextBalance ?? 0).toLocaleString()})`
            : `ผูกและตัดยอดหนี้ ฿${linkTx.amount.toLocaleString()} แล้ว`
        )
        fetchLinkTargets()
      } else if (syncAction === "DEPOSITED") {
        toast.success(
          syncDetail?.potName
            ? `ผูกและฝากเข้า “${syncDetail.potName}” ฿${linkTx.amount.toLocaleString()} แล้ว`
            : `ผูกและฝากเข้ากระปุกออม ฿${linkTx.amount.toLocaleString()} แล้ว`
        )
        fetchLinkTargets()
      } else if (syncAction === "INV_BOUGHT") {
        toast.success(
          `ผูกและบันทึกซื้อเข้า “${syncDetail?.investmentName || "พอร์ตลงทุน"}” ฿${linkTx.amount.toLocaleString()} แล้ว`
        )
        fetchLinkTargets()
      } else if (syncReason) {
        toast.warning(syncReason)
      } else if (payload.linkedPotId) {
        toast.success("ผูกกับกระปุกออมแล้ว — เมื่อติ๊กจ่ายแล้วจะฝากเงินให้อัตโนมัติครั้งเดียว")
      } else if (payload.linkedDebtId) {
        toast.success("ผูกกับหนี้สินแล้ว — เมื่อติ๊กจ่ายแล้วจะตัดยอดหนี้ให้อัตโนมัติครั้งเดียว")
      } else if (payload.linkedInvestmentId) {
        toast.success("ผูกกับสินทรัพย์ลงทุนแล้ว — เมื่อติ๊กจ่ายแล้วจะบันทึกซื้อเข้าพอร์ตให้อัตโนมัติ")
      } else {
        toast.success("ยกเลิกการผูกข้อมูลแล้ว")
      }
    } catch {
      toast.error("เชื่อมต่อไม่สำเร็จ")
    } finally {
      setSavingLink(false)
    }
  }

  const openLinkDialog = (tx: Tx) => {
    setLinkTx(tx)
    fetchLinkTargets()
  }

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1)
    setMonth(d.getMonth() + 1)
    setYear(d.getFullYear())
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
    setSubDrafts((prev) =>
      prev[id] ? prev : { ...prev, [id]: { title: "", amount: "", date: todayInputDate() } }
    )
  }

  const updateDraft = (id: string, field: "title" | "amount" | "date", value: string) => {
    setSubDrafts((prev) => ({
      ...prev,
      [id]: {
        title: prev[id]?.title || "",
        amount: prev[id]?.amount || "",
        date: prev[id]?.date || todayInputDate(),
        [field]: value,
      },
    }))
  }

  const executeToggleSettled = async (
    tx: Tx,
    nextVal: boolean,
    invBuy?: { price: number; quantity: number; fee: number }
  ) => {
    // Optimistic update
    setTxs((prev) => prev.map((t) => (t.id === tx.id ? { ...t, isSettled: nextVal } : t)))

    try {
      const res = await fetch("/api/finance/transactions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: tx.id, isSettled: nextVal, ...(invBuy ? { invBuy } : {}) }),
      })
      if (!res.ok) throw new Error()
      const updated = await res.json()
      const { syncAction, syncDetail, syncReason, ...record } = updated
      setTxs((prev) => prev.map((t) => (t.id === tx.id ? record : t)))

      if (syncAction === "DEPOSITED") {
        toast.success(
          syncDetail?.potName
            ? `ฝากเข้า “${syncDetail.potName}” ฿${tx.amount.toLocaleString()} อัตโนมัติ (คงเหลือ ฿${Number(syncDetail.nextBalance ?? 0).toLocaleString()})`
            : `จ่ายแล้ว + ฝากเข้ากระปุกออม ฿${tx.amount.toLocaleString()} อัตโนมัติ`
        )
        fetchLinkTargets()
      } else if (syncAction === "DEPOSIT_REVERSED") {
        toast.info(`ยกเลิกแล้ว + ถอนคืนจากกระปุกออม ฿${tx.amount.toLocaleString()}`)
        fetchLinkTargets()
      } else if (syncAction === "DEBT_PAID") {
        toast.success(
          syncDetail
            ? `ตัดยอด ${syncDetail.debtName || "หนี้"} แล้ว · ต้น ฿${Number(syncDetail.principalPaid ?? 0).toLocaleString()} / ดอก ฿${Number(syncDetail.interestPaid ?? 0).toLocaleString()} (คงเหลือ ฿${Number(syncDetail.nextBalance ?? 0).toLocaleString()})`
            : `จ่ายแล้ว + ตัดยอดหนี้ ฿${tx.amount.toLocaleString()} อัตโนมัติ`
        )
        fetchLinkTargets()
      } else if (syncAction === "DEBT_REVERSED") {
        toast.info(`ยกเลิกแล้ว + คืนยอดหนี้เรียบร้อย`)
        fetchLinkTargets()
      } else if (syncAction === "INV_BOUGHT") {
        toast.success(
          `บันทึกซื้อเข้า “${syncDetail?.investmentName || "พอร์ตลงทุน"}” ฿${tx.amount.toLocaleString()} อัตโนมัติ`
        )
        fetchLinkTargets()
      } else if (syncAction === "INV_REVERSED") {
        toast.info(`ยกเลิกแล้ว + คืนหน่วย/ต้นทุน “${syncDetail?.investmentName || "พอร์ตลงทุน"}”`)
        fetchLinkTargets()
      } else if (syncReason) {
        toast.warning(`ติ๊กสถานะแล้ว แต่ยังไม่ได้ตัดยอดหนี้: ${syncReason}`)
      } else {
        toast.success(
          nextVal
            ? tx.type === "INCOME"
              ? "ทำเครื่องหมาย: รับเงินแล้ว"
              : "ทำเครื่องหมาย: จ่ายเงินแล้ว"
            : "ยกเลิกสถานะเรียบร้อย"
        )
      }
    } catch {
      // Rollback
      setTxs((prev) => prev.map((t) => (t.id === tx.id ? { ...t, isSettled: !nextVal } : t)))
      toast.error("อัปเดตสถานะไม่สำเร็จ (กรุณาตรวจสอบการอัปเดตฐานข้อมูล)")
    }
  }

  const toggleSettled = async (tx: Tx) => {
    const nextVal = !tx.isSettled
    const invIdTag = parseClientNoteTag(tx.note, "invId")
    const invTxTag = parseClientNoteTag(tx.note, "invTx")

    // If checking ON a linked investment expense, ask for actual fill price / qty / fee
    if (nextVal && tx.type === "EXPENSE" && invIdTag && !invTxTag) {
      const inv = investments.find((i) => i.id === invIdTag)
      const avgCost = inv && inv.quantity > 0 ? inv.costBasis / inv.quantity : 0
      const defPrice = inv?.currentPrice && inv.currentPrice > 0 ? inv.currentPrice : avgCost > 0 ? avgCost : tx.amount
      const defQty = defPrice > 0 ? Math.round((tx.amount / defPrice) * 1_000_000) / 1_000_000 : 1
      setInvConfirmTx(tx)
      setInvBuyPrice(String(Math.round(defPrice * 1000) / 1000))
      setInvBuyQty(String(defQty))
      setInvBuyFee("0")
      return
    }

    await executeToggleSettled(tx, nextVal)
  }

  const submitInvBuyConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!invConfirmTx) return
    const price = Number(invBuyPrice)
    const quantity = Number(invBuyQty)
    const fee = Math.max(0, Number(invBuyFee) || 0)
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(quantity) || quantity <= 0) {
      toast.error("กรุณากรอกราคาต่อหน่วยและจำนวนหน่วยที่ถูกต้อง")
      return
    }
    setInvBuySaving(true)
    const target = invConfirmTx
    setInvConfirmTx(null)
    await executeToggleSettled(target, true, { price, quantity, fee })
    setInvBuySaving(false)
  }

  const handleAddSubItem = async (e: React.FormEvent, txId: string) => {
    e.preventDefault()
    const draft = subDrafts[txId]
    if (!draft?.title.trim()) {
      toast.error("กรุณากรอกชื่อรายการย่อย")
      return
    }
    const amountNum = Number(draft.amount)
    if (!amountNum || amountNum <= 0) {
      toast.error("กรุณากรอกจำนวนเงินที่ถูกต้อง")
      return
    }

    setSubmittingId(txId)
    try {
      const res = await fetch("/api/finance/transactions/sub-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: txId,
          title: draft.title.trim(),
          amount: amountNum,
          date: draft.date || todayInputDate(),
        }),
      })
      if (!res.ok) throw new Error()
      const created: SubItem = await res.json()

      setTxs((prev) =>
        prev.map((t) =>
          t.id === txId ? { ...t, subItems: [created, ...(t.subItems || [])] } : t
        )
      )
      setSubDrafts((prev) => ({
        ...prev,
        [txId]: { title: "", amount: "", date: draft.date || todayInputDate() },
      }))
      toast.success("เพิ่มรายการย่อยแล้ว")
    } catch {
      toast.error("เพิ่มรายการย่อยไม่สำเร็จ")
    } finally {
      setSubmittingId(null)
    }
  }

  const handleDeleteSubItem = async (txId: string, subId: string) => {
    if (!confirm("ต้องการลบรายการย่อยนี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/finance/transactions/sub-items?id=${subId}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error()
      setTxs((prev) =>
        prev.map((t) =>
          t.id === txId
            ? { ...t, subItems: (t.subItems || []).filter((s) => s.id !== subId) }
            : t
        )
      )
      toast.success("ลบรายการย่อยแล้ว")
    } catch {
      toast.error("ลบรายการย่อยไม่สำเร็จ")
    }
  }

  const handleDelete = async (id: string) => {
    const target = txs.find((t) => t.id === id)
    const msg =
      target?.linkedSavingTxId || target?.linkedDebtPaymentId
        ? "รายการนี้ผูกกับเงินออม/หนี้สินอยู่ หากลบจะคืนยอดให้อัตโนมัติ ต้องการลบใช่หรือไม่?"
        : "ต้องการลบรายการนี้ใช่หรือไม่?"
    if (!confirm(msg)) return
    try {
      const res = await fetch(`/api/finance/transactions?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบรายการแล้ว")
      fetchTxs()
      fetchLinkTargets()
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  // Monthly summary stats
  const totalIncome = txs.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0)
  const totalExpense = txs.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0)
  const netBalance = totalIncome - totalExpense
  const settledCount = txs.filter((t) => t.isSettled).length

  const filtered = txs
    .filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter.toUpperCase()) return false
      if (statusFilter === "settled" && !tx.isSettled) return false
      if (statusFilter === "pending" && tx.isSettled) return false
      return true
    })
    .sort((a, b) => {
      const aDone = a.isSettled ? 1 : 0
      const bDone = b.isSettled ? 1 : 0
      if (aDone !== bDone) return aDone - bDone
      return new Date(b.date).getTime() - new Date(a.date).getTime()
    })

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <ListChecks className="h-5 w-5 shrink-0 text-emerald-500 sm:h-6 sm:w-6" />
            <span className="truncate">รายรับ-รายจ่าย</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            ติ๊กถูกเมื่อรับ/จ่ายแล้ว และกดกางรายการย่อยเพื่อจดว่าใช้จ่ายอะไรไปบ้าง
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            aria-label="ดึงมาตรฐานเดือนนี้"
            title="ดึงมาตรฐานเดือนนี้"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            disabled={applyingTemplate}
            onClick={applyStandardTemplate}
          >
            {applyingTemplate ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="ml-1.5 hidden sm:inline">ดึงมาตรฐานเดือนนี้</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            aria-label="จัดการมาตรฐาน"
            title="จัดการมาตรฐาน"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            onClick={() => setTemplateOpen(true)}
          >
            <Settings2 className="h-4 w-4" />
            <span className="ml-1.5 hidden sm:inline">จัดการมาตรฐาน</span>
          </Button>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger
              render={
                <Button
                  size="sm"
                  className="h-9 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm"
                />
              }
            >
              <Plus className="mr-1 h-4 w-4" />
              <span className="sm:hidden">เพิ่ม</span>
              <span className="hidden sm:inline">เพิ่มรายการ</span>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
              <DialogHeader>
                <DialogTitle>เพิ่มรายรับ / รายจ่าย</DialogTitle>
                <DialogDescription>สร้างรายการใหม่ เช่น เงินเดือน หรือ งบกินรายเดือน</DialogDescription>
              </DialogHeader>
              <TransactionForm onSuccess={() => { setOpen(false); fetchTxs() }} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editTx} onOpenChange={(val) => !val && setEditTx(null)}>
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>แก้ไขรายการ</DialogTitle>
            <DialogDescription>แก้ไขเฉพาะเดือนนี้ได้อิสระ ไม่กระทบรายการมาตรฐานของเดือนอื่น</DialogDescription>
          </DialogHeader>
          {editTx && (
            <TransactionForm
              initialData={editTx}
              onSuccess={() => {
                setEditTx(null)
                fetchTxs()
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Standard Monthly Template Manager Dialog */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent className="sm:max-w-[540px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-emerald-500" />
              รายการมาตรฐานประจำเดือน (Template)
            </DialogTitle>
            <DialogDescription>
              ตั้งค่ารายการรับ-จ่ายที่ใช้เหมือนกันทุกเดือน แล้วกด “ดึงมาตรฐานเดือนนี้” เพื่อสร้าง Checklist ประจำเดือนนั้นๆ และแก้ไขเฉพาะเดือนได้อิสระ
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex justify-end">
              <Dialog open={openAddTemplate} onOpenChange={setOpenAddTemplate}>
                <DialogTrigger
                  render={
                    <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" />
                  }
                >
                  <Plus className="mr-1 h-4 w-4" /> เพิ่มรายการมาตรฐาน
                </DialogTrigger>
                <DialogContent className="glass-card border-border/60">
                  <DialogHeader>
                    <DialogTitle>เพิ่มรายการมาตรฐานใหม่</DialogTitle>
                  </DialogHeader>
                  <RecurringForm
                    defaultType="EXPENSE"
                    onSuccess={() => {
                      setOpenAddTemplate(false)
                      fetchTemplates()
                      toast.success("เพิ่มรายการมาตรฐานแล้ว")
                    }}
                  />
                </DialogContent>
              </Dialog>
            </div>

            {loadingTemplates ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
              </div>
            ) : templates.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border/70 py-8 text-center text-xs text-muted-foreground">
                ยังไม่มีรายการมาตรฐานประจำเดือน
              </p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {templates.map((tpl) => {
                  const isInc = tpl.type === "INCOME"
                  return (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/80 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{tpl.name}</p>
                        <p className="text-muted-foreground">
                          {isInc ? "รายรับ" : "รายจ่าย"}
                          {tpl.dayOfMonth ? ` · วันที่ ${tpl.dayOfMonth}` : ""}
                          {tpl.category ? ` · ${tpl.category.name}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "mr-1 font-bold tabular-nums",
                            isInc ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {isInc ? "+" : "-"}฿{tpl.amount.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          aria-label="แก้ไข"
                          onClick={() => setEditTemplate(tpl)}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-blue-500"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="ลบ"
                          onClick={() => deleteTemplate(tpl.id)}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Atomic Link Dialog (Savings Pot / Debt / Investment) */}
      <Dialog open={!!linkTx} onOpenChange={(val) => !val && setLinkTx(null)}>
        <DialogContent className="sm:max-w-[440px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-emerald-500" />
              ผูกกับเงินออม / หนี้สิน / การลงทุน
            </DialogTitle>
            <DialogDescription>
              {linkTx
                ? `รายการ “${linkTx.description || "ไม่ระบุชื่อ"}” (฿${linkTx.amount.toLocaleString()}) · เมื่อติ๊กจ่ายแล้วจะอัปเดตยอดให้อัตโนมัติครั้งเดียว และคืนยอดได้เมื่อยกเลิกติ๊ก`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
            {/* Saving Pots */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <PiggyBank className="h-3.5 w-3.5 text-emerald-500" />
                กระปุกเงินออม
              </p>
              {savingPots.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  ยังไม่มีกระปุกเงินออม ·{" "}
                  <Link href="/finance/savings" className="font-semibold text-emerald-600 hover:underline">
                    ไปสร้างกระปุก
                  </Link>
                </p>
              ) : (
                savingPots.map((pot) => {
                  const isLinked = linkTx?.linkedPotId === pot.id
                  return (
                    <button
                      key={pot.id}
                      type="button"
                      disabled={savingLink}
                      onClick={() => saveLink({ linkedPotId: pot.id, linkedDebtId: null })}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition",
                        isLinked
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-border/60 bg-background/80 hover:border-emerald-500/40"
                      )}
                    >
                      <div>
                        <p className="font-semibold text-foreground">{pot.name}</p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          ออมแล้ว ฿{pot.savedAmount.toLocaleString()} / ฿{pot.targetAmount.toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {isLinked ? "ผูกอยู่" : "เลือก"}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            {/* Debts */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Landmark className="h-3.5 w-3.5 text-rose-500" />
                หนี้สิน
              </p>
              {debts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  ยังไม่มีหนี้ที่ติดตาม ·{" "}
                  <Link href="/finance/debt" className="font-semibold text-rose-600 hover:underline">
                    ไปเพิ่มหนี้
                  </Link>
                </p>
              ) : (
                debts.map((debt) => {
                  const isLinked = linkTx?.linkedDebtId === debt.id
                  return (
                    <button
                      key={debt.id}
                      type="button"
                      disabled={savingLink}
                      onClick={() => saveLink({ linkedPotId: null, linkedDebtId: debt.id })}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition",
                        isLinked
                          ? "border-rose-500 bg-rose-500/10"
                          : "border-border/60 bg-background/80 hover:border-rose-500/40"
                      )}
                    >
                      <div>
                        <p className="font-semibold text-foreground">{debt.name}</p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          คงเหลือ ฿{debt.currentBalance.toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                        {isLinked ? "ผูกอยู่" : "เลือก"}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            {/* Investments */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <TrendingUp className="h-3.5 w-3.5 text-sky-500" />
                สินทรัพย์ลงทุน
              </p>
              {investments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  ยังไม่มีสินทรัพย์ลงทุน ·{" "}
                  <Link href="/finance/investments" className="font-semibold text-sky-600 hover:underline">
                    ไปเพิ่มสินทรัพย์
                  </Link>
                </p>
              ) : (
                investments.map((inv) => {
                  const isLinked = parseClientNoteTag(linkTx?.note, "invId") === inv.id
                  const marketVal =
                    (inv.currentPrice || (inv.quantity > 0 ? inv.costBasis / inv.quantity : 0)) *
                    inv.quantity
                  return (
                    <button
                      key={inv.id}
                      type="button"
                      disabled={savingLink}
                      onClick={() =>
                        saveLink({
                          linkedPotId: null,
                          linkedDebtId: null,
                          linkedInvestmentId: inv.id,
                        })
                      }
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition",
                        isLinked
                          ? "border-sky-500 bg-sky-500/10"
                          : "border-border/60 bg-background/80 hover:border-sky-500/40"
                      )}
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {inv.name}
                          {inv.ticker ? ` (${inv.ticker})` : ""}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          มูลค่า ฿{Math.round(marketVal).toLocaleString()} · ทุน ฿{inv.costBasis.toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {isLinked ? "ผูกอยู่" : "เลือก"}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            {(linkTx?.linkedPotId ||
              linkTx?.linkedDebtId ||
              parseClientNoteTag(linkTx?.note, "invId")) && (
              <Button
                variant="outline"
                size="sm"
                disabled={savingLink}
                onClick={() =>
                  saveLink({ linkedPotId: null, linkedDebtId: null, linkedInvestmentId: null })
                }
                className="w-full text-muted-foreground hover:text-rose-500"
              >
                ยกเลิกการผูกข้อมูล
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Actual Investment Fill Price Dialog (simplified 1-click for GPF/PVD) */}
      <Dialog open={!!invConfirmTx} onOpenChange={(val) => !val && setInvConfirmTx(null)}>
        <DialogContent className="sm:max-w-[400px] glass-card border-border/60">
          {(() => {
            const invIdTag = invConfirmTx ? parseClientNoteTag(invConfirmTx.note, "invId") : null
            const targetInv = invIdTag ? investments.find((i) => i.id === invIdTag) : null
            const isBalanceFund = Boolean(
              invConfirmTx &&
                /(กบข|gpf|pvd|สำรองเลี้ยงชีพ)/i.test(
                  `${targetInv?.name || ""} ${targetInv?.ticker || ""} ${invConfirmTx.description || ""}`
                )
            )
            const displayInvName = targetInv?.name || invConfirmTx?.description || "กบข."

            if (isBalanceFund && invConfirmTx) {
              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-sky-600 dark:text-sky-400">
                      <TrendingUp className="h-5 w-5" />
                      ยืนยันบวกเข้า {displayInvName}
                    </DialogTitle>
                    <DialogDescription>
                      บวกยอดเงินเข้าบัญชี {displayInvName} และบันทึกต้นทุนลดหย่อนภาษี
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={submitInvBuyConfirm} className="space-y-4 pt-1">
                    <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 py-4 text-center">
                      <p className="text-xs text-sky-700 dark:text-sky-300">บวกเข้า {displayInvName}</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-300">
                        +฿{invConfirmTx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <Button
                      type="submit"
                      disabled={invBuySaving}
                      className="h-11 w-full bg-sky-600 text-white hover:bg-sky-700"
                    >
                      {invBuySaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                      ยืนยัน
                    </Button>
                  </form>
                </>
              )
            }

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-sky-600 dark:text-sky-400">
                    <TrendingUp className="h-5 w-5" />
                    ยืนยันราคาซื้อจริง
                  </DialogTitle>
                  <DialogDescription>
                    {invConfirmTx
                      ? `${invConfirmTx.description || "ลงทุน"} (ยอดที่จ่าย ฿${invConfirmTx.amount.toLocaleString()}) — กรอกราคา/หน่วยจริงตามสลิปเพื่อให้ต้นทุนเฉลี่ยแม่นยำ`
                      : ""}
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={submitInvBuyConfirm} className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">ราคาต่อหน่วย (฿)</label>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={invBuyPrice}
                        onChange={(e) => {
                          const v = e.target.value
                          setInvBuyPrice(v)
                          const p = Number(v)
                          const f = Math.max(0, Number(invBuyFee) || 0)
                          if (invConfirmTx && p > 0) {
                            const net = Math.max(0, invConfirmTx.amount - f)
                            setInvBuyQty(String(Math.round((net / p) * 1_000_000) / 1_000_000))
                          }
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">จำนวนหน่วย</label>
                      <Input
                        type="number"
                        step="any"
                        min="0.000001"
                        required
                        value={invBuyQty}
                        onChange={(e) => setInvBuyQty(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">ค่าธรรมเนียม (฿)</label>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      value={invBuyFee}
                      onChange={(e) => {
                        const v = e.target.value
                        setInvBuyFee(v)
                        const p = Number(invBuyPrice)
                        const f = Math.max(0, Number(v) || 0)
                        if (invConfirmTx && p > 0) {
                          const net = Math.max(0, invConfirmTx.amount - f)
                          setInvBuyQty(String(Math.round((net / p) * 1_000_000) / 1_000_000))
                        }
                      }}
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={() => setInvConfirmTx(null)}
                    >
                      ยกเลิก
                    </Button>
                    <Button
                      type="submit"
                      disabled={invBuySaving}
                      className="flex-1 bg-sky-600 text-white hover:bg-sky-700"
                    >
                      {invBuySaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                      ยืนยันบันทึกซื้อ
                    </Button>
                  </div>
                </form>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      {/* Edit Template Item Dialog */}
      <Dialog open={!!editTemplate} onOpenChange={(val) => !val && setEditTemplate(null)}>
        <DialogContent className="glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>แก้ไขรายการมาตรฐาน</DialogTitle>
          </DialogHeader>
          {editTemplate && (
            <RecurringForm
              initialData={editTemplate}
              onSuccess={() => {
                setEditTemplate(null)
                fetchTemplates()
                toast.success("อัปเดตรายการมาตรฐานแล้ว")
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Month Switcher + Summary KPI Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/90 px-3 py-2 shadow-sm">
          <button
            type="button"
            aria-label="เดือนก่อนหน้า"
            onClick={() => shiftMonth(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-foreground sm:text-base">
            {THAI_MONTHS[month - 1]} {year + 543}
          </span>
          <button
            type="button"
            aria-label="เดือนถัดไป"
            onClick={() => shiftMonth(1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-muted-foreground">รายรับรวม</p>
            <p className="mt-1 text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-lg">
              ฿{totalIncome.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-muted-foreground">รายจ่ายรวม</p>
            <p className="mt-1 text-base font-bold tabular-nums text-rose-600 dark:text-rose-400 sm:text-lg">
              ฿{totalExpense.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-muted-foreground">คงเหลือสุทธิ</p>
            <p
              className={cn(
                "mt-1 text-base font-bold tabular-nums sm:text-lg",
                netBalance >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}
            >
              {netBalance >= 0 ? "+" : ""}฿{netBalance.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-muted-foreground">เช็กแล้ว (รับ/จ่าย)</p>
            <p className="mt-1 text-base font-bold tabular-nums text-foreground sm:text-lg">
              {settledCount} / {txs.length}{" "}
              <span className="text-xs font-medium text-muted-foreground">รายการ</span>
            </p>
          </div>
        </div>
      </div>

      {/* Compact Single-Row Pill Filters */}
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            { id: "all", label: "ทั้งหมด", active: "bg-foreground text-background shadow-sm" },
            { id: "income", label: "รายรับ", active: "bg-emerald-600 text-white shadow-sm" },
            { id: "expense", label: "รายจ่าย", active: "bg-rose-500 text-white shadow-sm" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTypeFilter(opt.id)}
            className={cn(
              "inline-flex shrink-0 touch-manipulation items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
              typeFilter === opt.id
                ? opt.active
                : "border border-border/60 bg-card/90 text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        ))}

        <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden="true" />

        {(
          [
            { id: "all", label: "ทุกสถานะ", active: "bg-foreground text-background shadow-sm" },
            { id: "pending", label: "ยังไม่เช็ก", active: "bg-amber-500 text-white shadow-sm" },
            { id: "settled", label: "รับ/จ่ายแล้ว", active: "bg-emerald-600 text-white shadow-sm" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setStatusFilter(opt.id)}
            className={cn(
              "inline-flex shrink-0 touch-manipulation items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
              statusFilter === opt.id
                ? opt.active
                : "border border-border/60 bg-card/90 text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Checklist Cards */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/70 bg-card/60 px-4 py-12 text-center text-sm text-muted-foreground">
          <p>ไม่พบรายการในเดือนนี้</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={applyingTemplate}
              onClick={applyStandardTemplate}
            >
              {applyingTemplate ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-4 w-4" />
              )}
              ดึงรายการมาตรฐานเดือนนี้
            </Button>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> เพิ่มรายการเอง
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((tx) => {
            const isIncome = tx.type === "INCOME"
            const isSettled = Boolean(tx.isSettled)
            const subItems = tx.subItems || []
            const subTotal = subItems.reduce((sum, s) => sum + s.amount, 0)
            const remaining = tx.amount - subTotal
            const spentPct = tx.amount > 0 ? Math.min(100, Math.round((subTotal / tx.amount) * 100)) : 0
            const isOver = subTotal > tx.amount
            const isExpanded = Boolean(expandedIds[tx.id])
            const draft = subDrafts[tx.id] || { title: "", amount: "", date: todayInputDate() }

            return (
              <div
                key={tx.id}
                className={cn(
                  "overflow-hidden rounded-2xl border bg-card/95 shadow-sm transition-all",
                  isSettled
                    ? "border-emerald-500/30 bg-emerald-500/[0.03]"
                    : "border-border/60"
                )}
              >
                {/* Main Row */}
                <div className="p-3.5 sm:flex sm:items-center sm:gap-3 sm:p-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                    {/* Checklist Toggle */}
                    <button
                      type="button"
                      onClick={() => toggleSettled(tx)}
                      aria-label={isSettled ? "ยกเลิกสถานะ" : isIncome ? "ติ๊กรับเงินแล้ว" : "ติ๊กจ่ายเงินแล้ว"}
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 transition-all active:scale-90 sm:mt-0",
                        isSettled
                          ? "border-emerald-500 bg-emerald-500 text-white shadow-sm"
                          : "border-border bg-background text-transparent hover:border-emerald-500/60"
                      )}
                    >
                      <Check className="h-4.5 w-4.5" strokeWidth={3} />
                    </button>

                    {/* Info Block (full width on mobile) */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-sm font-bold sm:text-base",
                            isSettled ? "text-foreground/70 line-through" : "text-foreground"
                          )}
                        >
                          {tx.description || "ไม่ระบุชื่อรายการ"}
                        </span>

                        {/* Mobile amount aligned top-right with title */}
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-0.5 text-sm font-bold tabular-nums sm:hidden",
                            isIncome
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {isIncome ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          ฿{tx.amount.toLocaleString()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            isSettled
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          )}
                        >
                          {isIncome
                            ? isSettled ? "รับแล้ว" : "ยังไม่รับ"
                            : isSettled ? "จ่ายแล้ว" : "ยังไม่จ่าย"}
                        </span>
                        <span className="shrink-0 whitespace-nowrap">
                          {new Date(tx.date).toLocaleDateString("th-TH")}
                        </span>
                        {tx.recurringId && (
                          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                            มาตรฐาน
                          </span>
                        )}
                        {tx.category && (
                          <span
                            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: `${tx.category.color}20`,
                              color: tx.category.color,
                            }}
                          >
                            {tx.category.name}
                          </span>
                        )}
                        {(() => {
                          if (tx.linkedPotId) {
                            const potName = savingPots.find((p) => p.id === tx.linkedPotId)?.name || "กระปุกออม"
                            const synced = Boolean(tx.linkedSavingTxId)
                            return (
                              <button
                                type="button"
                                onClick={() => openLinkDialog(tx)}
                                className={cn(
                                  "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold transition",
                                  synced
                                    ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300"
                                )}
                              >
                                <PiggyBank className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {synced ? `ฝากเข้า ${potName}` : `ผูก ${potName}`}
                                </span>
                              </button>
                            )
                          }
                          if (tx.linkedDebtId) {
                            const debtName = debts.find((d) => d.id === tx.linkedDebtId)?.name || "หนี้สิน"
                            const synced = Boolean(tx.linkedDebtPaymentId)
                            return (
                              <button
                                type="button"
                                onClick={() => openLinkDialog(tx)}
                                className={cn(
                                  "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold transition",
                                  synced
                                    ? "bg-rose-600/15 text-rose-700 dark:text-rose-300"
                                    : "bg-rose-500/10 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300"
                                )}
                              >
                                <Landmark className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {synced ? `ตัดยอด ${debtName}` : `ผูก ${debtName}`}
                                </span>
                              </button>
                            )
                          }
                          const invIdTag = parseClientNoteTag(tx.note, "invId")
                          const invTxTag = parseClientNoteTag(tx.note, "invTx")
                          if (invIdTag || invTxTag) {
                            const invName =
                              investments.find((i) => i.id === invIdTag)?.name || "พอร์ตลงทุน"
                            const synced = Boolean(invTxTag)
                            return (
                              <button
                                type="button"
                                onClick={() => openLinkDialog(tx)}
                                className={cn(
                                  "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold transition",
                                  synced
                                    ? "bg-sky-600/15 text-sky-700 dark:text-sky-300"
                                    : "bg-sky-500/10 text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-300"
                                )}
                              >
                                <TrendingUp className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {synced ? `ซื้อเข้า ${invName}` : `ผูก ${invName}`}
                                </span>
                              </button>
                            )
                          }
                          const kind = detectLinkKind(tx)
                          if (kind === "investment") {
                            return (
                              <button
                                type="button"
                                onClick={() => openLinkDialog(tx)}
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
                              >
                                <TrendingUp className="h-3 w-3 shrink-0" /> ผูกพอร์ตลงทุน
                              </button>
                            )
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openLinkDialog(tx)}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
                            >
                              <Link2 className="h-3 w-3 shrink-0" /> ผูกออม/หนี้/ลงทุน
                            </button>
                          )
                        })()}
                      </div>

                      {/* Sub-item budget progress bar (when sub-items exist) */}
                      {subItems.length > 0 && (
                        <div className="max-w-md pt-1">
                          <div className="mb-1 flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground">
                              ใช้ไปแล้ว <strong className="tabular-nums text-foreground">฿{subTotal.toLocaleString()}</strong> / ฿{tx.amount.toLocaleString()}
                            </span>
                            <span
                              className={cn(
                                "font-semibold tabular-nums",
                                isOver ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              {isOver
                                ? `เกิน ฿${Math.abs(remaining).toLocaleString()}`
                                : `เหลือ ฿${remaining.toLocaleString()}`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                isOver ? "bg-rose-500" : "bg-emerald-500"
                              )}
                              style={{ width: `${spentPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions (bottom-right row on mobile, inline right on desktop) */}
                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-border/40 pt-2 sm:mt-0 sm:shrink-0 sm:gap-2 sm:border-t-0 sm:pt-0">
                    <span
                      className={cn(
                        "hidden items-center gap-0.5 text-base font-bold tabular-nums sm:inline-flex",
                        isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {isIncome ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      ฿{tx.amount.toLocaleString()}
                    </span>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(tx.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition",
                          isExpanded
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-muted/80 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span>ย่อย ({subItems.length})</span>
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 transition-transform duration-200",
                            isExpanded && "rotate-180"
                          )}
                        />
                      </button>

                      <button
                        type="button"
                        aria-label="แก้ไข"
                        onClick={() => setEditTx(tx)}
                        className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-blue-500"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="ลบ"
                        onClick={() => handleDelete(tx.id)}
                        className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Collapsible Sub-item Droplist Panel */}
                {isExpanded && (
                  <div className="border-t border-border/50 bg-muted/30 px-3.5 py-3.5 sm:px-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        รายการย่อยใน “{tx.description || "รายการนี้"}”
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        รวม <strong className="text-foreground">฿{subTotal.toLocaleString()}</strong> ·{" "}
                        <span className={isOver ? "font-semibold text-rose-600 dark:text-rose-400" : "font-semibold text-emerald-600 dark:text-emerald-400"}>
                          {isOver ? `เกินงบ ฿${Math.abs(remaining).toLocaleString()}` : `คงเหลือ ฿${remaining.toLocaleString()}`}
                        </span>
                      </span>
                    </div>

                    {/* Quick Add Sub-Item Form */}
                    <form
                      onSubmit={(e) => handleAddSubItem(e, tx.id)}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_120px_140px_auto]"
                    >
                      <Input
                        placeholder="เพิ่มรายการย่อย เช่น ข้าวมันไก่, กาแฟ..."
                        value={draft.title}
                        onChange={(e) => updateDraft(tx.id, "title", e.target.value)}
                        className="h-9 bg-background text-xs sm:text-sm"
                      />
                      <Input
                        type="number"
                        step="0.001"
                        min="0"
                        placeholder="จำนวนเงิน"
                        value={draft.amount}
                        onChange={(e) => updateDraft(tx.id, "amount", e.target.value)}
                        className="h-9 bg-background text-xs sm:text-sm tabular-nums"
                      />
                      <Input
                        type="date"
                        value={draft.date}
                        onChange={(e) => updateDraft(tx.id, "date", e.target.value)}
                        className="h-9 bg-background text-xs sm:text-sm"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={submittingId === tx.id}
                        className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        {submittingId === tx.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Plus className="mr-1 h-4 w-4" /> เพิ่ม
                          </>
                        )}
                      </Button>
                    </form>

                    {/* Sub-item List */}
                    {subItems.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-border/60 bg-background/50 py-4 text-center text-xs text-muted-foreground">
                        ยังไม่มีรายการย่อย สามารถกรอกช่องด้านบนเพื่อจดรายละเอียดการใช้จ่ายได้
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {subItems.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border/40 bg-background/85 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{sub.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {new Date(sub.date).toLocaleDateString("th-TH")}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-bold tabular-nums text-foreground">
                                ฿{sub.amount.toLocaleString()}
                              </span>
                              <button
                                type="button"
                                aria-label="ลบรายการย่อย"
                                onClick={() => handleDeleteSubItem(tx.id, sub.id)}
                                className="rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
