"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import {
  ArrowDownRight,
  ArrowUpRight,
  Wallet,
  PiggyBank,
  Loader2,
  ChevronRight,
  Plus,
  Receipt,
} from "lucide-react"
import { SpendingAnalysisCard } from "@/components/finance/SpendingAnalysisCard"
import { DebtTrackerCard } from "@/components/finance/DebtTrackerCard"
import { RecurringIncomeCard } from "@/components/finance/RecurringIncomeCard"
import { cn } from "@/lib/utils"

const DownloadReportButton = dynamic(
  () => import("@/components/pdf/DownloadReportButton").then((m) => m.DownloadReportButton),
  { ssr: false }
)

type SummaryData = {
  totalIncome: number
  totalExpense: number
  netCashflow: number
  netWorth: number
  savingsRate: number
  byCategory: { name: string; value: number; color: string }[]
  recentTransactions: {
    id: string
    description: string
    date: string
    amount: number
    type: string
  }[]
  cashflow: { month: string; income: number; expense: number }[]
  bureauStatus?: { reportedDebt: number; realDebt: number }
}

export default function FinanceDashboardPage() {
  const [data, setData] = useState<SummaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/finance/summary")
      if (res.ok) {
        setData(await res.json())
        setErrorMsg(null)
      } else {
        const err = await res.json().catch(() => ({}))
        setErrorMsg(`เกิดข้อผิดพลาด (${res.status}): ${err.error || res.statusText}`)
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ"
      setErrorMsg(`Network Error: ${msg}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
      </div>
    )
  }

  if (errorMsg) {
    return <div className="py-20 text-center text-sm text-rose-500">{errorMsg}</div>
  }

  if (!data) {
    return <div className="py-20 text-center text-sm text-muted-foreground">ไม่พบข้อมูลการเงิน</div>
  }

  const totalCatExpense = data.byCategory.reduce((s, c) => s + c.value, 0)

  return (
    <div className="mx-auto max-w-6xl space-y-5 md:space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            ภาพรวมการเงิน
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            สรุปรายรับ รายจ่าย หนี้สิน และรายได้ประจำของเดือนนี้
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/finance/transactions"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            บันทึกรายรับ-จ่าย
          </Link>
          <DownloadReportButton />
        </div>
      </div>

      {/* 1. 4 Core KPI Cards (2x2 on mobile -> 4 cols on desktop) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Card className="border-emerald-500/25 bg-card/90 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 pb-1 sm:p-4 sm:pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">ความมั่งคั่งสุทธิ</CardTitle>
            <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-2xl">
              ฿{data.netWorth.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">ทรัพย์สิน − หนี้สิน</p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 pb-1 sm:p-4 sm:pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">รายรับเดือนนี้</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-lg font-bold tabular-nums text-foreground sm:text-2xl">
              ฿{data.totalIncome.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">รวมรายการประจำแล้ว</p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 pb-1 sm:p-4 sm:pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">รายจ่ายเดือนนี้</CardTitle>
            <ArrowDownRight className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-lg font-bold tabular-nums text-foreground sm:text-2xl">
              ฿{data.totalExpense.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {data.totalIncome > 0
                ? `${Math.round((data.totalExpense / data.totalIncome) * 100)}% ของรายรับ`
                : "ยังไม่มีรายรับเดือนนี้"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 pb-1 sm:p-4 sm:pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">อัตราการออม</CardTitle>
            <PiggyBank className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-lg font-bold tabular-nums text-foreground sm:text-2xl">
              {data.totalIncome > 0 ? `${data.savingsRate.toFixed(1)}%` : "—"}
            </p>
            <p
              className={cn(
                "mt-0.5 text-[11px] font-medium tabular-nums",
                data.netCashflow >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}
            >
              คงเหลือ {data.netCashflow >= 0 ? "+" : ""}฿{data.netCashflow.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2. Spending Health Analysis */}
      <SpendingAnalysisCard
        totalIncome={data.totalIncome}
        totalExpense={data.totalExpense}
        savingsRate={data.savingsRate}
        byCategory={data.byCategory}
        totalDebt={data.bureauStatus?.realDebt || 0}
      />

      {/* 3. Debt Tracker & Recurring Income */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div id="debt-tracker">
          <DebtTrackerCard onChanged={fetchData} />
        </div>
        <RecurringIncomeCard onChanged={fetchData} />
      </div>

      {/* 4. Core Charts (2 Columns on Desktop) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Cashflow 6 Months */}
        <Card className="border-border/60 bg-card/90 shadow-sm lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">รายรับ vs รายจ่าย (6 เดือนล่าสุด)</CardTitle>
            <CardDescription className="text-xs">
              เปรียบเทียบแนวโน้มกระแสเงินสดรายเดือน
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[260px] pl-1 sm:h-[290px]">
            {data.cashflow.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <BarChart data={data.cashflow} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `฿${Math.round(v / 1000)}k`}
                  />
                  <RechartsTooltip
                    formatter={(value: unknown) => `฿${Number(value).toLocaleString()}`}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--card)",
                      color: "var(--foreground)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} name="รายรับ" />
                  <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} name="รายจ่าย" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                ยังไม่มีข้อมูลรายรับ-รายจ่าย
              </div>
            )}
          </CardContent>
        </Card>

        {/* Expense by Category with Readable Legend */}
        <Card className="border-border/60 bg-card/90 shadow-sm lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">สัดส่วนรายจ่ายเดือนนี้</CardTitle>
            <CardDescription className="text-xs">
              แยกตามหมวดหมู่ที่ใช้จ่ายมากที่สุด
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.byCategory.length > 0 ? (
              <>
                <div className="h-[190px]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={data.byCategory}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {data.byCategory.map((entry, i) => (
                          <Cell key={`cell-${i}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value: unknown) => `฿${Number(value).toLocaleString()}`}
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid var(--border)",
                          backgroundColor: "var(--card)",
                          color: "var(--foreground)",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Clear legend list */}
                <div className="space-y-1.5">
                  {data.byCategory.map((cat) => {
                    const pct = totalCatExpense > 0 ? (cat.value / totalCatExpense) * 100 : 0
                    return (
                      <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="truncate text-foreground">{cat.name}</span>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-foreground">
                          ฿{cat.value.toLocaleString()}{" "}
                          <span className="font-normal text-muted-foreground">({pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              <div className="flex h-[240px] items-center justify-center text-xs text-muted-foreground">
                ยังไม่มีรายจ่ายในเดือนนี้
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5. Recent Transactions */}
      <Card className="border-border/60 bg-card/90 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Receipt className="h-4.5 w-4.5 text-emerald-500" />
              รายการล่าสุด
            </CardTitle>
            <CardDescription className="text-xs">5 รายการเคลื่อนไหวล่าสุด</CardDescription>
          </div>
          <Link
            href="/finance/transactions"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            ดูทั้งหมด
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>

        <CardContent>
          {data.recentTransactions.length > 0 ? (
            <div className="divide-y divide-border/50">
              {data.recentTransactions.map((tx) => {
                const isIncome = tx.type === "INCOME"
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                          isIncome
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                            : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {isIncome ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {tx.description || "ไม่ระบุชื่อรายการ"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(tx.date).toLocaleDateString("th-TH")}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "shrink-0 text-sm font-bold tabular-nums",
                        isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {isIncome ? "+" : "-"}฿{tx.amount.toLocaleString()}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-muted-foreground">
              ยังไม่มีรายการรายรับ-รายจ่าย
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
