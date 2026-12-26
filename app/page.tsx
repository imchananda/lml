import { getCurrentUserId } from "@/lib/auth-helper"
import { prisma } from "@/lib/prisma"
import { processRecurringTransactions } from "@/lib/recurring-helper"
import { calculateBMI } from "@/lib/calculators/health"
import { calculateReadingProgress } from "@/lib/calculators/study"
import Link from "next/link"
import { redirect } from "next/navigation"
import {
  Wallet,
  Heart,
  GraduationCap,
  ListTodo,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Clock,
  Flame,
  BookOpen,
  Plus,
  TrendingUp,
  Target,
  Calendar,
  AlertCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

/** Get current calendar date/time parts in Asia/Bangkok (UTC+7) regardless of server timezone. */
function getBangkokNowParts(now: Date) {
  const bkk = new Date(now.getTime() + BANGKOK_OFFSET_MS)
  return {
    year: bkk.getUTCFullYear(),
    month: bkk.getUTCMonth(), // 0-11
    day: bkk.getUTCDate(),
    dayOfWeek: bkk.getUTCDay(), // 0-6
    hour: bkk.getUTCHours(),
  }
}

/** Convert a stored Date to its Bangkok calendar key YYYY-MM-DD and date parts. */
function toBangkokCalendar(d: Date) {
  const bkk = new Date(d.getTime() + BANGKOK_OFFSET_MS)
  const year = bkk.getUTCFullYear()
  const month = bkk.getUTCMonth()
  const day = bkk.getUTCDate()
  return {
    year,
    month,
    day,
    dayOfWeek: bkk.getUTCDay(),
    dayIndex: Math.floor(Date.UTC(year, month, day) / 86_400_000),
  }
}

function shortBmiCategory(fullCategory: string) {
  return fullCategory.split(" (")[0]
}

export default async function HomeHubPage() {
  const userId = await getCurrentUserId()
  if (!userId) {
    redirect("/login")
  }

  // Ensure recurring items are up to date so monthly totals match /finance
  await processRecurringTransactions(userId)

  // Compute accurate Asia/Bangkok date boundaries
  const now = new Date()
  const bkk = getBangkokNowParts(now)
  const todayDayIndex = Math.floor(Date.UTC(bkk.year, bkk.month, bkk.day) / 86_400_000)

  // Exact Bangkok day range converted back to UTC instants
  const todayStart = new Date(Date.UTC(bkk.year, bkk.month, bkk.day) - BANGKOK_OFFSET_MS)
  const todayEnd = new Date(Date.UTC(bkk.year, bkk.month, bkk.day + 1) - BANGKOK_OFFSET_MS - 1)

  // Monthly range matches /api/finance/summary (UTC month start, exclusive end)
  const monthStart = new Date(Date.UTC(bkk.year, bkk.month, 1))
  const monthEnd = new Date(Date.UTC(bkk.year, bkk.month + 1, 1))

  // Fetch all data in parallel
  const [
    totalSavings,
    activeDebts,
    investments,
    incomeAgg,
    expenseAgg,
    latestMetric,
    healthProfile,
    todayCalories,
    activeExam,
    allBooks,
    todayStudySessions,
    todayTodosCandidate,
  ] = await Promise.all([
    // 1. Finance
    prisma.savingPot.aggregate({ _sum: { savedAmount: true }, where: { userId, isActive: true } }),
    prisma.debt.findMany({ where: { userId, isActive: true } }),
    prisma.investment.findMany({ where: { userId } }),
    prisma.transaction.aggregate({
      _sum: { amount: true },
      where: { userId, type: "INCOME", date: { gte: monthStart, lt: monthEnd } },
    }),
    prisma.transaction.aggregate({
      _sum: { amount: true },
      where: { userId, type: "EXPENSE", date: { gte: monthStart, lt: monthEnd } },
    }),

    // 2. Health
    prisma.bodyMetric.findFirst({ where: { userId }, orderBy: { date: "desc" } }),
    prisma.healthProfile.findFirst({
      where: { userId },
      select: { heightCm: true },
    }),
    prisma.calorieLog.aggregate({
      _sum: { calories: true },
      where: { userId, date: { gte: todayStart, lte: todayEnd } },
    }),

    // 3. Study
    prisma.studyExam.findFirst({ where: { userId, isActive: true } }),
    prisma.studyBook.findMany({
      where: { userId },
      select: { currentPage: true, totalPages: true, status: true },
    }),
    prisma.studySession.findMany({
      where: { userId, date: { gte: todayStart, lte: todayEnd } },
      include: { subject: true },
      orderBy: { createdAt: "desc" },
    }),

    // 4. Todo
    prisma.todoTask.findMany({
      where: {
        userId,
        OR: [
          { date: { gte: todayStart, lte: todayEnd } },
          { isRecurring: true, date: { lte: todayEnd } },
        ],
      },
      include: { category: true },
    }),
  ])

  // ── Todo calculations (Bangkok calendar day) ──
  const todayTodos = todayTodosCandidate
    .filter((task) => {
      if (!task.isRecurring) return true

      const taskCal = toBangkokCalendar(new Date(task.date))
      if (taskCal.dayIndex > todayDayIndex) return false

      if (task.recurFrequency === "DAILY") return true
      if (task.recurFrequency === "WEEKLY") return bkk.dayOfWeek === taskCal.dayOfWeek
      if (task.recurFrequency === "MONTHLY") return bkk.day === taskCal.day
      return false
    })
    .map((task) => {
      if (task.isRecurring && task.status === "COMPLETED") {
        const completedCal = task.completedAt ? toBangkokCalendar(new Date(task.completedAt)) : null
        if (!completedCal || completedCal.dayIndex !== todayDayIndex) {
          return { ...task, status: "PENDING" as const, completedAt: null }
        }
      }
      return task
    })

  const totalTodoToday = todayTodos.length
  const completedTodoToday = todayTodos.filter((t) => t.status === "COMPLETED").length
  const remainingTodoCount = Math.max(0, totalTodoToday - completedTodoToday)
  const todoProgressPct = totalTodoToday > 0 ? Math.round((completedTodoToday / totalTodoToday) * 100) : 0
  const pendingTodosPreview = todayTodos
    .filter((t) => t.status !== "COMPLETED")
    .sort((a, b) => {
      const weights: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 }
      const diff = (weights[b.priority] || 2) - (weights[a.priority] || 2)
      if (diff !== 0) return diff
      return a.sortOrder - b.sortOrder
    })
    .slice(0, 5)

  // ── Finance calculations (aligned with /api/finance/summary) ──
  const totalSavingsVal = totalSavings._sum.savedAmount || 0

  let totalDebtVal = 0
  if (activeDebts.length > 0) {
    let latestTime = 0
    activeDebts.forEach((d) => {
      if (!d.asOfDate) return
      const time = new Date(d.asOfDate).getTime()
      if (time > latestTime) latestTime = time
    })
    if (latestTime > 0) {
      const latestCal = toBangkokCalendar(new Date(latestTime))
      totalDebtVal = activeDebts
        .filter((d) => {
          if (!d.asOfDate) return false
          const dCal = toBangkokCalendar(new Date(d.asOfDate))
          return dCal.month === latestCal.month && dCal.year === latestCal.year
        })
        .reduce((sum, d) => sum + d.currentBalance, 0)
    }
  }

  let unpricedInvestmentCount = 0
  const totalInvestmentValue = investments.reduce((sum, inv) => {
    if (inv.currentPrice && inv.currentPrice > 0) {
      return sum + inv.currentPrice * inv.quantity
    }
    unpricedInvestmentCount += 1
    return sum
  }, 0)

  const totalAssets = totalSavingsVal + totalInvestmentValue
  const netWorth = totalAssets - totalDebtVal

  const monthlyIncome = incomeAgg._sum.amount || 0
  const monthlyExpense = expenseAgg._sum.amount || 0
  const monthlyCashflow = monthlyIncome - monthlyExpense
  const maxFlow = Math.max(monthlyIncome, monthlyExpense, 1)
  const incomeBarPct = monthlyIncome > 0 ? Math.max(4, Math.round((monthlyIncome / maxFlow) * 100)) : 0
  const expenseBarPct = monthlyExpense > 0 ? Math.max(4, Math.round((monthlyExpense / maxFlow) * 100)) : 0
  const hasCashflowData = monthlyIncome > 0 || monthlyExpense > 0
  const savingRatePct = monthlyIncome > 0 ? Math.round((monthlyCashflow / monthlyIncome) * 100) : null

  // ── Health calculations (reuses lib/calculators/health.ts) ──
  const currentWeight = latestMetric?.weightKg ?? null
  const height = healthProfile?.heightCm ?? null
  const bmiData = currentWeight && height ? calculateBMI(currentWeight, height) : null
  const bmiLabel = bmiData ? shortBmiCategory(bmiData.category) : "ยังไม่มีข้อมูล"
  const calorieIntake = todayCalories._sum.calories || 0

  // ── Study calculations (reuses lib/calculators/study.ts) ──
  const totalBooks = allBooks.length
  const completedBooks = allBooks.filter((b) => b.status === "COMPLETED").length
  const readingProgressPct = calculateReadingProgress(allBooks)

  let daysToExam: number | null = null
  if (activeExam) {
    const examCal = toBangkokCalendar(new Date(activeExam.examDate))
    daysToExam = Math.max(0, examCal.dayIndex - todayDayIndex)
  }

  const todayStudyMinutes = todayStudySessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0)
  const todayStudyPages = todayStudySessions.reduce((sum, s) => sum + (s.pagesRead || 0), 0)

  // Greeting & Thai date in Asia/Bangkok
  let greeting = "สวัสดีตอนเช้า"
  if (bkk.hour >= 12 && bkk.hour < 17) greeting = "สวัสดีตอนบ่าย"
  else if (bkk.hour >= 17 && bkk.hour < 22) greeting = "สวัสดีตอนเย็น"
  else if (bkk.hour >= 22 || bkk.hour < 5) greeting = "สวัสดีตอนค่ำ"

  const thaiDateString = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now)

  const thaiMonthLabel = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    month: "short",
    year: "numeric",
  }).format(now)

  const priorityMeta: Record<string, { label: string; dot: string; badge: string }> = {
    HIGH: {
      label: "สูง",
      dot: "bg-rose-500",
      badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    },
    MEDIUM: {
      label: "กลาง",
      dot: "bg-amber-500",
      badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    },
    LOW: {
      label: "ต่ำ",
      dot: "bg-emerald-500",
      badge: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    },
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 md:space-y-6 animate-in fade-in duration-300">
      {/* 1. Mobile-First Hero Card */}
      <section className="rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {thaiDateString}
            </p>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
              {greeting}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              สรุปภาพรวมวันนี้แบบสั้น เข้าใจง่าย กดบันทึกได้ทันที
            </p>
          </div>

          {/* 2x2 Thumb-friendly Quick Actions on Mobile */}
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
            <Link
              href="/finance/transactions"
              className="flex min-h-[52px] touch-manipulation select-none items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.97] hover:bg-emerald-700"
            >
              <Plus className="h-4.5 w-4.5 shrink-0" />
              <span>รายรับ-จ่าย</span>
            </Link>
            <Link
              href="/todo"
              className="flex min-h-[52px] touch-manipulation select-none items-center justify-center gap-2 rounded-2xl border border-border/70 bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition active:scale-[0.97] hover:bg-muted"
            >
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-violet-500" />
              <span>เพิ่มงาน</span>
            </Link>
            <Link
              href="/health/calories"
              className="flex min-h-[52px] touch-manipulation select-none items-center justify-center gap-2 rounded-2xl border border-border/70 bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition active:scale-[0.97] hover:bg-muted"
            >
              <Flame className="h-4.5 w-4.5 shrink-0 text-amber-500" />
              <span>จดมื้ออาหาร</span>
            </Link>
            <Link
              href="/study/progress"
              className="flex min-h-[52px] touch-manipulation select-none items-center justify-center gap-2 rounded-2xl border border-border/70 bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition active:scale-[0.97] hover:bg-muted"
            >
              <BookOpen className="h-4.5 w-4.5 shrink-0 text-sky-500" />
              <span>จดการอ่าน</span>
            </Link>
          </div>
        </div>

        {/* 2x2 KPI Strip on Mobile -> 4 columns on Desktop */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-3 lg:grid-cols-4">
          <Link
            href="/finance"
            className="rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-emerald-500/30 active:scale-[0.99] sm:rounded-2xl sm:p-3.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">ความมั่งคั่งสุทธิ</p>
            <p className="mt-1 truncate text-base font-bold tabular-nums text-foreground sm:text-xl">
              ฿{netWorth.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </p>
          </Link>

          <Link
            href="/finance/transactions"
            className="rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-emerald-500/30 active:scale-[0.99] sm:rounded-2xl sm:p-3.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">เงินคงเหลือเดือนนี้</p>
            <p
              className={cn(
                "mt-1 truncate text-base font-bold tabular-nums sm:text-xl",
                !hasCashflowData
                  ? "text-muted-foreground"
                  : monthlyCashflow >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              {hasCashflowData
                ? `${monthlyCashflow >= 0 ? "+" : ""}฿${monthlyCashflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                : "฿0"}
            </p>
          </Link>

          <Link
            href="/todo"
            className="rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-violet-500/30 active:scale-[0.99] sm:rounded-2xl sm:p-3.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">งานวันนี้</p>
            <p className="mt-1 text-base font-bold tabular-nums text-foreground sm:text-xl">
              {completedTodoToday}/{totalTodoToday}{" "}
              <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 sm:text-xs">
                {todoProgressPct}%
              </span>
            </p>
          </Link>

          <Link
            href="/study/progress"
            className="rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-sky-500/30 active:scale-[0.99] sm:rounded-2xl sm:p-3.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">อ่านวันนี้</p>
            <p className="mt-1 text-base font-bold tabular-nums text-foreground sm:text-xl">
              {todayStudyMinutes}{" "}
              <span className="text-[11px] font-medium text-muted-foreground sm:text-xs">นาที</span>
            </p>
          </Link>
        </div>
      </section>

      {/* 2. Main 4 Module Cards (Mobile: single column compact cards) */}
      <section className="space-y-3">
        <h2 className="px-0.5 text-sm font-bold text-foreground sm:text-base">หมวดหมู่หลัก</h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {/* Finance */}
          <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground sm:text-base">การเงิน</h3>
                    <p className="truncate text-[11px] text-muted-foreground">ออม · ลงทุน · หนี้</p>
                  </div>
                </div>
                {savingRatePct !== null && (
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                      savingRatePct >= 0
                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {savingRatePct >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                    {savingRatePct}%
                  </span>
                )}
              </div>

              <div className="mt-4">
                <p className="text-[11px] text-muted-foreground">ความมั่งคั่งสุทธิ</p>
                <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  ฿{netWorth.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-2.5 text-xs">
                <div>
                  <p className="text-[11px] text-muted-foreground">ทรัพย์สินรวม</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    ฿{totalAssets.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">หนี้คงเหลือ</p>
                  <p className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    ฿{totalDebtVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </p>
                </div>
              </div>

              {unpricedInvestmentCount > 0 && (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  มี {unpricedInvestmentCount} รายการลงทุนที่ยังไม่มีราคาตลาด
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Link
                  href="/finance/transactions"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  รายรับ-จ่าย
                </Link>
                <Link
                  href="/finance/savings"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  เงินออม
                </Link>
                <Link
                  href="/finance/investments"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  ลงทุน
                </Link>
              </div>
            </div>

            <Link
              href="/finance"
              className="mt-3.5 flex min-h-[48px] touch-manipulation items-center justify-between border-t border-border/50 pt-2.5 text-sm font-semibold text-emerald-600 active:opacity-70 dark:text-emerald-400"
            >
              <span>เปิดหน้าการเงิน</span>
              <ChevronRight className="h-4.5 w-4.5" />
            </Link>
          </div>

          {/* Health */}
          <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400">
                    <Heart className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground sm:text-base">สุขภาพ</h3>
                    <p className="truncate text-[11px] text-muted-foreground">น้ำหนัก · แคลอรี</p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  {bmiLabel}
                </span>
              </div>

              <div className="mt-4">
                <p className="text-[11px] text-muted-foreground">น้ำหนักล่าสุด</p>
                <p className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {currentWeight !== null ? `${currentWeight} กก.` : "—"}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-2.5 text-xs">
                <div>
                  <p className="text-[11px] text-muted-foreground">ค่า BMI</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    {bmiData ? bmiData.score.toFixed(1) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">แคลอรีวันนี้</p>
                  <p className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {calorieIntake.toLocaleString()} kcal
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Link
                  href="/health/log"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400"
                >
                  ร่างกาย
                </Link>
                <Link
                  href="/health/calories"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400"
                >
                  แคลอรี
                </Link>
                <Link
                  href="/health/calories?tab=workouts"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400"
                >
                  ออกกำลัง
                </Link>
              </div>
            </div>

            <Link
              href="/health"
              className="mt-3.5 flex min-h-[48px] touch-manipulation items-center justify-between border-t border-border/50 pt-2.5 text-sm font-semibold text-amber-600 active:opacity-70 dark:text-amber-400"
            >
              <span>เปิดหน้าสุขภาพ</span>
              <ChevronRight className="h-4.5 w-4.5" />
            </Link>
          </div>

          {/* Study */}
          <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground sm:text-base">การเรียน</h3>
                    <p className="truncate text-[11px] text-muted-foreground">อ่านหนังสือ · สอบ</p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {readingProgressPct}%
                </span>
              </div>

              <div className="mt-4">
                <p className="truncate text-[11px] text-muted-foreground">
                  {activeExam ? `นับถอยหลัง ${activeExam.name}` : "วันสอบที่เหลือ"}
                </p>
                <p className="text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {daysToExam !== null ? `${daysToExam} วัน` : "ยังไม่ตั้งเป้า"}
                </p>
              </div>

              <div className="mt-3 space-y-2 rounded-xl bg-muted/50 p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">ความคืบหน้า (ตามหน้า)</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    จบ {completedBooks}/{totalBooks} เล่ม
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/60">
                  <div
                    className="h-full rounded-full bg-sky-500 transition-all duration-500"
                    style={{ width: `${readingProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Link
                  href="/study/books"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400"
                >
                  หนังสือ
                </Link>
                <Link
                  href="/study/scores"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400"
                >
                  คะแนนสอบ
                </Link>
                <Link
                  href="/study/schedule"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400"
                >
                  ตารางอ่าน
                </Link>
              </div>
            </div>

            <Link
              href="/study"
              className="mt-3.5 flex min-h-[48px] touch-manipulation items-center justify-between border-t border-border/50 pt-2.5 text-sm font-semibold text-sky-600 active:opacity-70 dark:text-sky-400"
            >
              <span>เปิดหน้าการเรียน</span>
              <ChevronRight className="h-4.5 w-4.5" />
            </Link>
          </div>

          {/* Todo */}
          <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:bg-violet-400/15 dark:text-violet-400">
                    <ListTodo className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground sm:text-base">งานวันนี้</h3>
                    <p className="truncate text-[11px] text-muted-foreground">เช็กลิสต์ · งานประจำ</p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                  {todoProgressPct}%
                </span>
              </div>

              <div className="mt-4">
                <p className="text-[11px] text-muted-foreground">ทำเสร็จแล้ววันนี้</p>
                <p className="text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
                  {completedTodoToday} / {totalTodoToday} งาน
                </p>
              </div>

              <div className="mt-3 space-y-2 rounded-xl bg-muted/50 p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">คงเหลือ</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {remainingTodoCount} งาน
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/60">
                  <div
                    className="h-full rounded-full bg-violet-500 transition-all duration-500"
                    style={{ width: `${todoProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Link
                  href="/todo"
                  className="rounded-lg bg-muted/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:bg-violet-500/10 hover:text-violet-600 dark:hover:text-violet-400"
                >
                  งานทั้งหมด
                </Link>
              </div>
            </div>

            <Link
              href="/todo"
              className="mt-3.5 flex min-h-[48px] touch-manipulation items-center justify-between border-t border-border/50 pt-2.5 text-sm font-semibold text-violet-600 active:opacity-70 dark:text-violet-400"
            >
              <span>จัดการงานวันนี้</span>
              <ChevronRight className="h-4.5 w-4.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Today's Details (Mobile stacked -> Desktop 3 columns) */}
      <section className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-3">
        {/* Cashflow Snapshot */}
        <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
          <div>
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                รายรับ-รายจ่ายเดือนนี้
              </h3>
              <span className="text-[11px] text-muted-foreground">{thaiMonthLabel}</span>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">รายรับ</span>
                  <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    ฿{monthlyIncome.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${incomeBarPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">รายจ่าย</span>
                  <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    ฿{monthlyExpense.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-rose-500 transition-all duration-500"
                    style={{ width: `${expenseBarPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border/50 bg-muted/40 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">คงเหลือสุทธิ</span>
                  <span
                    className={cn(
                      "text-sm font-bold tabular-nums",
                      !hasCashflowData
                        ? "text-muted-foreground"
                        : monthlyCashflow >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {hasCashflowData
                      ? `${monthlyCashflow >= 0 ? "+" : ""}฿${monthlyCashflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                      : "฿0"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {savingRatePct !== null
                    ? `อัตราการออมเดือนนี้ ${savingRatePct}%`
                    : "ยังไม่มีรายรับในเดือนนี้"}
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/finance/transactions"
            className="mt-4 flex min-h-[36px] items-center justify-between border-t border-border/50 pt-2.5 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            <span>ดูรายการทั้งหมด</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Today's Pending Todos */}
        <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
          <div>
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Target className="h-4 w-4 text-violet-500" />
                งานที่ยังไม่เสร็จ
              </h3>
              <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                ค้าง {remainingTodoCount} งาน
              </span>
            </div>

            {pendingTodosPreview.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 px-4 py-6 text-center">
                <CheckCircle2 className="mb-1.5 h-7 w-7 text-emerald-500/80" />
                <p className="text-sm font-medium text-foreground">ไม่มีงานค้างวันนี้</p>
                <p className="mt-0.5 text-xs text-muted-foreground">ครบเรียบร้อยแล้ว</p>
              </div>
            ) : (
              <div className="space-y-2">
                {pendingTodosPreview.map((task) => {
                  const pMeta = priorityMeta[task.priority] || priorityMeta.MEDIUM
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/70 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", pMeta.dot)} />
                        <span className="truncate text-sm font-medium text-foreground">{task.title}</span>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          pMeta.badge
                        )}
                      >
                        {pMeta.label}
                      </span>
                    </div>
                  )
                })}
                {remainingTodoCount > pendingTodosPreview.length && (
                  <p className="pt-0.5 text-right text-[11px] text-muted-foreground">
                    แสดง {pendingTodosPreview.length} จาก {remainingTodoCount} งานที่ค้าง
                  </p>
                )}
              </div>
            )}
          </div>

          <Link
            href="/todo"
            className="mt-4 flex min-h-[36px] items-center justify-between border-t border-border/50 pt-2.5 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400"
          >
            <span>จัดการงานทั้งหมด</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Today's Study Log */}
        <div className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm sm:p-5">
          <div>
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <BookOpen className="h-4 w-4 text-sky-500" />
                บันทึกการอ่านวันนี้
              </h3>
              <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                รวม {todayStudyMinutes} นาที
              </span>
            </div>

            {todayStudySessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 px-4 py-6 text-center">
                <BookOpen className="mb-1.5 h-7 w-7 text-sky-500/70" />
                <p className="text-sm font-medium text-foreground">ยังไม่ได้อ่านวันนี้</p>
                <p className="mt-0.5 text-xs text-muted-foreground">กดปุ่ม “จดการอ่าน” เพื่อเริ่มต้น</p>
              </div>
            ) : (
              <div className="space-y-2">
                {todayStudySessions.slice(0, 5).map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/70 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {session.subject?.name || "อ่านหนังสือทั่วไป"}
                      </p>
                      {session.note && (
                        <p className="truncate text-xs text-muted-foreground">{session.note}</p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                        <Clock className="h-3 w-3" />
                        {session.durationMinutes} นาที
                      </span>
                      {session.pagesRead ? (
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {session.pagesRead} หน้า
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
                {todayStudyPages > 0 && (
                  <p className="pt-0.5 text-right text-[11px] text-muted-foreground">
                    รวมทั้งหมด {todayStudyPages} หน้าวันนี้
                  </p>
                )}
              </div>
            )}
          </div>

          <Link
            href="/study"
            className="mt-4 flex min-h-[36px] items-center justify-between border-t border-border/50 pt-2.5 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
          >
            <span>เปิดหน้าการเรียน</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  )
}
