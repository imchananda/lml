"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Activity, CheckCircle2, AlertTriangle, TrendingUp, Info } from "lucide-react"
import { cn } from "@/lib/utils"

type CategorySlice = { name: string; value: number; color: string }

type SpendingAnalysisProps = {
  totalIncome: number
  totalExpense: number
  savingsRate: number
  byCategory: CategorySlice[]
  totalDebt?: number
}

export function SpendingAnalysisCard({
  totalIncome,
  totalExpense,
  savingsRate,
  byCategory,
  totalDebt = 0,
}: SpendingAnalysisProps) {
  const hasData = totalIncome > 0 || totalExpense > 0
  const expenseRatio = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 0
  const remaining = totalIncome - totalExpense
  const topCategory = byCategory.length > 0 ? byCategory[0] : null
  const topCatShare = topCategory && totalExpense > 0 ? (topCategory.value / totalExpense) * 100 : 0

  // Deterministic Financial Health Score (0 - 100)
  let score = 50
  if (totalIncome > 0) {
    if (savingsRate >= 30) score = 95
    else if (savingsRate >= 20) score = 84
    else if (savingsRate >= 10) score = 70
    else if (savingsRate >= 0) score = 55
    else score = Math.max(15, 45 + savingsRate)
  } else if (totalExpense > 0) {
    score = 30
  }

  // Adjust slightly for concentration & debt
  if (topCatShare > 45 && totalExpense > 0) score -= 8
  if (totalDebt > 0 && totalIncome > 0 && totalDebt > totalIncome * 6) score -= 10
  score = Math.max(0, Math.min(100, Math.round(score)))

  let verdict = {
    label: "รอข้อมูลเดือนนี้",
    color: "text-muted-foreground",
    badge: "bg-muted text-muted-foreground border-border",
    bar: "bg-muted-foreground/40",
  }

  if (hasData) {
    if (score >= 80) {
      verdict = {
        label: "สุขภาพการเงินดีมาก",
        color: "text-emerald-600 dark:text-emerald-400",
        badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
        bar: "bg-emerald-500",
      }
    } else if (score >= 65) {
      verdict = {
        label: "อยู่ในเกณฑ์ดี",
        color: "text-sky-600 dark:text-sky-400",
        badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
        bar: "bg-sky-500",
      }
    } else if (score >= 50) {
      verdict = {
        label: "พอใช้ · ควรเพิ่มการออม",
        color: "text-amber-600 dark:text-amber-400",
        badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
        bar: "bg-amber-500",
      }
    } else {
      verdict = {
        label: "ควรระวัง · รายจ่ายสูงเกินไป",
        color: "text-rose-600 dark:text-rose-400",
        badge: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
        bar: "bg-rose-500",
      }
    }
  }

  const insights: Array<{ tone: "good" | "warn" | "bad" | "info"; title: string; detail: string }> = []

  if (!hasData) {
    insights.push({
      tone: "info",
      title: "ยังไม่มีข้อมูลรายรับ-รายจ่ายเดือนนี้",
      detail: "ไปที่หน้ารายรับ-จ่าย เพื่อบันทึกรายการ แล้วระบบจะวิเคราะห์สุขภาพการใช้เงินให้ทันที",
    })
  } else {
    // 1. Savings rate check
    if (totalIncome <= 0) {
      insights.push({
        tone: "warn",
        title: "มีรายจ่ายแต่ยังไม่มีรายรับในเดือนนี้",
        detail: `ใช้จ่ายไปแล้ว ฿${totalExpense.toLocaleString()} ลองเพิ่มรายรับประจำเดือนเพื่อให้ระบบคำนวณสัดส่วนได้แม่นยำ`,
      })
    } else if (savingsRate >= 20) {
      insights.push({
        tone: "good",
        title: `อัตราการออมดีเยี่ยม (${savingsRate.toFixed(1)}%)`,
        detail: `ผ่านเกณฑ์มาตรฐาน 20% เหลือเงินเก็บ/ลงทุน ฿${remaining.toLocaleString()} ในเดือนนี้`,
      })
    } else if (savingsRate >= 0) {
      const targetSave = Math.round(totalIncome * 0.2)
      const gap = Math.max(0, targetSave - remaining)
      insights.push({
        tone: "warn",
        title: `อัตราการออมค่อนข้างตึง (${savingsRate.toFixed(1)}%)`,
        detail: `ใช้จ่ายไป ${expenseRatio.toFixed(1)}% ของรายรับ หากลดรายจ่ายอีก ~฿${gap.toLocaleString()} จะถึงเป้าออม 20%`,
      })
    } else {
      insights.push({
        tone: "bad",
        title: `รายจ่ายสูงกว่ารายรับ ฿${Math.abs(remaining).toLocaleString()}`,
        detail: `เดือนนี้ใช้เกินรายรับ (${expenseRatio.toFixed(0)}%) ควรทบทวนรายการไม่จำเป็นทันที`,
      })
    }

    // 2. Top expense category
    if (topCategory && totalExpense > 0) {
      if (topCatShare > 40) {
        insights.push({
          tone: "warn",
          title: `หมวด “${topCategory.name}” สูงถึง ${topCatShare.toFixed(0)}% ของรายจ่าย`,
          detail: `ยอด ฿${topCategory.value.toLocaleString()} ลองแยกจดรายการย่อยในหมวดนี้เพื่อดูว่าจุดไหนลดได้บ้าง`,
        })
      } else {
        insights.push({
          tone: "info",
          title: `หมวดที่ใช้สูงสุดคือ “${topCategory.name}” (${topCatShare.toFixed(0)}%)`,
          detail: `ยอด ฿${topCategory.value.toLocaleString()} สัดส่วนการกระจายรายจ่ายยังอยู่ในเกณฑ์สมดุล`,
        })
      }
    }

    // 3. Debt context
    if (totalDebt > 0) {
      insights.push({
        tone: "info",
        title: `มีหนี้คงเหลือที่ติดตามอยู่ ฿${totalDebt.toLocaleString()}`,
        detail:
          remaining > 0
            ? `สามารถแบ่งเงินคงเหลือเดือนนี้ ฿${Math.round(remaining * 0.3).toLocaleString()} ไปโปะหนี้เพิ่มเพื่อลดดอกเบี้ยได้`
            : "แนะนำให้ควบคุมรายจ่ายให้เป็นบวกก่อน แล้วกันงบโปะหนี้อย่างสม่ำเสมอ",
      })
    }
  }

  return (
    <Card className="glass-card border-border/60 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold sm:text-lg">
              <Activity className="h-5 w-5 text-emerald-500" />
              วิเคราะห์การใช้เงินเดือนนี้
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              ประเมินสุขภาพการเงินจากรายรับ รายจ่าย และภาระหนี้จริงของคุณ
            </CardDescription>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold",
              verdict.badge
            )}
          >
            {verdict.label}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Score meter */}
        {hasData && (
          <div className="rounded-2xl border border-border/50 bg-muted/40 p-3.5">
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-xs font-medium text-muted-foreground">คะแนนสุขภาพการเงิน</span>
              <span className={cn("text-2xl font-bold tabular-nums", verdict.color)}>
                {score}
                <span className="text-xs font-medium text-muted-foreground"> / 100</span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-border/60">
              <div
                className={cn("h-full rounded-full transition-all duration-500", verdict.bar)}
                style={{ width: `${score}%` }}
              />
            </div>
          </div>
        )}

        {/* Insight rows */}
        <div className="grid gap-2.5 md:grid-cols-3">
          {insights.map((item, idx) => (
            <div
              key={idx}
              className={cn(
                "flex items-start gap-2.5 rounded-xl border p-3 text-xs",
                item.tone === "good" && "border-emerald-500/20 bg-emerald-500/5",
                item.tone === "warn" && "border-amber-500/25 bg-amber-500/5",
                item.tone === "bad" && "border-rose-500/25 bg-rose-500/5",
                item.tone === "info" && "border-border/60 bg-background/60"
              )}
            >
              {item.tone === "good" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
              {item.tone === "warn" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
              {item.tone === "bad" && <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />}
              {item.tone === "info" && <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />}
              <div className="space-y-0.5">
                <p className="font-semibold text-foreground">{item.title}</p>
                <p className="leading-relaxed text-muted-foreground">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
