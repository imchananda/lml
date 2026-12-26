"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer,
  ReferenceLine, Legend, BarChart, Bar
} from "recharts"
import {
  Loader2, Umbrella, TrendingUp, AlertTriangle,
  CheckCircle2, Target, Zap, Info, ChevronDown
} from "lucide-react"
import { cn } from "@/lib/utils"

type RetirementData = {
  currentAge: number
  totalSavings: number
  totalInvestments: number
}

const STORAGE_KEY = "lml_retirement_plan_v1"

// ─── Helper: Corpus calculation (net of civil-servant pension) ───
function calcCorpus(
  currentNestEgg: number,
  monthlyContrib: number,
  netMonthlyNeed: number,
  returnRate: number,
  inflationRate: number,
  retireAge: number,
  lifeExpectancy: number,
  currentAge: number,
  targetOverride?: number | null,
) {
  const yearsToRetire = Math.max(retireAge - currentAge, 0)
  const yearsInRetirement = Math.max(lifeExpectancy - retireAge, 0)
  const realReturnRate = (returnRate - inflationRate) / 100
  const monthlyRealReturn = realReturnRate / 12
  const annualNeed = netMonthlyNeed * 12

  let targetCorpus = 0
  if (targetOverride && targetOverride > 0) {
    targetCorpus = targetOverride
  } else if (realReturnRate === 0) {
    targetCorpus = annualNeed * yearsInRetirement
  } else {
    targetCorpus = annualNeed * ((1 - Math.pow(1 + realReturnRate, -yearsInRetirement)) / realReturnRate)
  }

  let projectedCorpus = currentNestEgg
  const trajectoryData: { age: number; projected: number }[] = []

  for (let age = currentAge; age <= lifeExpectancy; age++) {
    trajectoryData.push({ age, projected: Math.max(0, projectedCorpus) })
    if (age < retireAge) {
      for (let m = 0; m < 12; m++) {
        projectedCorpus = projectedCorpus * (1 + returnRate / 100 / 12) + monthlyContrib
      }
    } else {
      for (let m = 0; m < 12; m++) {
        projectedCorpus = projectedCorpus * (1 + monthlyRealReturn) - netMonthlyNeed
      }
    }
  }

  const corpusAtRetirement = trajectoryData[yearsToRetire]?.projected || 0

  const r = returnRate / 100 / 12
  const n = yearsToRetire * 12
  let requiredMonthly = 0
  if (n > 0 && r > 0) {
    const fvNestEgg = currentNestEgg * Math.pow(1 + r, n)
    const shortfall = targetCorpus - fvNestEgg
    requiredMonthly = shortfall > 0 ? (shortfall * r) / (Math.pow(1 + r, n) - 1) : 0
  } else if (n > 0) {
    requiredMonthly = Math.max((targetCorpus - currentNestEgg) / n, 0)
  }

  return { targetCorpus, corpusAtRetirement, trajectoryData, requiredMonthly, yearsToRetire, yearsInRetirement }
}

export default function RetirementPage() {
  const [data, setData] = useState<RetirementData | null>(null)
  const [loading, setLoading] = useState(true)
  const [hydrated, setHydrated] = useState(false)

  // ─── Calculator State ───────────────────────────────────────
  const [retireAge, setRetireAge] = useState(60)
  const [lifeExpectancy, setLifeExpectancy] = useState(85)
  const [monthlyExpense, setMonthlyExpense] = useState(30000)
  const [monthlyPension, setMonthlyPension] = useState(0)
  const [monthlyContribution, setMonthlyContribution] = useState(5000)
  const [returnRate, setReturnRate] = useState(6)
  const [inflationRate, setInflationRate] = useState(2.5)
  const [use4PctTarget, setUse4PctTarget] = useState(false)
  const [showScenarios, setShowScenarios] = useState(false)

  // Load saved preferences from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const s = JSON.parse(raw)
        if (typeof s.retireAge === "number") setRetireAge(s.retireAge)
        if (typeof s.lifeExpectancy === "number") setLifeExpectancy(s.lifeExpectancy)
        if (typeof s.monthlyExpense === "number") setMonthlyExpense(s.monthlyExpense)
        if (typeof s.monthlyPension === "number") setMonthlyPension(s.monthlyPension)
        if (typeof s.monthlyContribution === "number") setMonthlyContribution(s.monthlyContribution)
        if (typeof s.returnRate === "number") setReturnRate(s.returnRate)
        if (typeof s.inflationRate === "number") setInflationRate(s.inflationRate)
        if (typeof s.use4PctTarget === "boolean") setUse4PctTarget(s.use4PctTarget)
      }
    } catch {}
    setHydrated(true)
  }, [])

  // Persist changes to localStorage
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          retireAge,
          lifeExpectancy,
          monthlyExpense,
          monthlyPension,
          monthlyContribution,
          returnRate,
          inflationRate,
          use4PctTarget,
        })
      )
    } catch {}
  }, [
    hydrated,
    retireAge,
    lifeExpectancy,
    monthlyExpense,
    monthlyPension,
    monthlyContribution,
    returnRate,
    inflationRate,
    use4PctTarget,
  ])

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/finance/retirement", { cache: "no-store" })
      if (res.ok) setData(await res.json())
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Safe defaults when data not yet loaded ──────────────────
  const currentAge = data?.currentAge ?? 30
  const currentNestEgg = (data?.totalSavings ?? 0) + (data?.totalInvestments ?? 0)
  const netMonthlyNeed = Math.max(0, monthlyExpense - monthlyPension)
  const corpus4pct = (netMonthlyNeed * 12) / 0.04

  // ─── Main Scenario ──────────────────────────────────────────
  const main = calcCorpus(
    currentNestEgg,
    monthlyContribution,
    netMonthlyNeed,
    returnRate,
    inflationRate,
    retireAge,
    lifeExpectancy,
    currentAge,
    use4PctTarget ? corpus4pct : null
  )
  const isOnTrack = main.corpusAtRetirement >= main.targetCorpus
  const progressPct =
    main.targetCorpus > 0
      ? Math.min((main.corpusAtRetirement / main.targetCorpus) * 100, 100)
      : 100
  const gap = Math.max(main.requiredMonthly - monthlyContribution, 0)

  // ─── Passive Income Crossover point ────────────────────────
  const crossoverAge = main.trajectoryData.findIndex((d) => {
    const passiveIncome = d.projected * ((returnRate - inflationRate) / 100 / 12) + monthlyPension
    return passiveIncome >= monthlyExpense
  })
  const crossoverPoint = crossoverAge >= 0 ? main.trajectoryData[crossoverAge]?.age : null

  // ─── 3 Scenario Comparison ──────────────────────────────────
  const scenarios = useMemo(() => [
    {
      label: "อนุรักษนิยม (5%)",
      color: "#64748b",
      result: calcCorpus(
        currentNestEgg,
        monthlyContribution,
        netMonthlyNeed,
        5,
        inflationRate,
        retireAge,
        lifeExpectancy,
        currentAge,
        use4PctTarget ? corpus4pct : null
      ),
    },
    {
      label: "ปานกลาง (7%)",
      color: "#6366f1",
      result: calcCorpus(
        currentNestEgg,
        monthlyContribution,
        netMonthlyNeed,
        7,
        inflationRate,
        retireAge,
        lifeExpectancy,
        currentAge,
        use4PctTarget ? corpus4pct : null
      ),
    },
    {
      label: "เชิงรุก (10%)",
      color: "#10b981",
      result: calcCorpus(
        currentNestEgg,
        monthlyContribution,
        netMonthlyNeed,
        10,
        inflationRate,
        retireAge,
        lifeExpectancy,
        currentAge,
        use4PctTarget ? corpus4pct : null
      ),
    },
  ], [
    currentNestEgg,
    monthlyContribution,
    netMonthlyNeed,
    inflationRate,
    retireAge,
    lifeExpectancy,
    currentAge,
    use4PctTarget,
    corpus4pct,
  ])

  const scenarioBarData = scenarios.map((s) => ({
    name: s.label,
    เงินก้อนที่จะมี: Math.round(s.result.corpusAtRetirement),
    เป้าหมาย: Math.round(main.targetCorpus),
  }))

  // ─── Guards (after all hooks) ────────────────────────────────
  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    )
  }
  if (!data) return null

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header */}
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight text-foreground sm:text-2xl">
          <Umbrella className="h-5 w-5 shrink-0 text-indigo-500 sm:h-6 sm:w-6" />
          วางแผนเกษียณ
        </h1>
        <p className="hidden text-xs text-muted-foreground sm:block">
          คำนวณเป้าหมายเงินก้อน ณ วันเกษียณ โดยนำเงินออม การลงทุน (รวม กบข.) และบำนาญข้าราชการมาคิดร่วมกัน
        </p>
      </div>

      {/* Top Progress + KPI Summary */}
      <Card className="glass-card border-indigo-500/20 bg-gradient-to-r from-indigo-500/5 to-violet-500/5 shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                ความคืบหน้าสู่เป้าหมายเกษียณ {use4PctTarget ? "(กฎ 4%)" : "(ตามช่วงอายุ)"}
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                มีอยู่แล้ว ฿{Math.round(currentNestEgg).toLocaleString()} (ออม ฿{Math.round(data.totalSavings).toLocaleString()} + ลงทุน/กบข. ฿{Math.round(data.totalInvestments).toLocaleString()})
              </p>
            </div>
            <div className={cn("text-xl font-black tabular-nums sm:text-2xl", isOnTrack ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>
              {progressPct.toFixed(1)}%
              <span className="ml-1.5 text-xs font-semibold">
                {isOnTrack ? "✓ ตามแผน" : "⚠ ยังไม่ถึงเป้า"}
              </span>
            </div>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-700",
                isOnTrack
                  ? "bg-gradient-to-r from-emerald-400 to-teal-500"
                  : "bg-gradient-to-r from-amber-400 to-orange-500"
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="rounded-xl border border-border/50 bg-background/70 p-2.5">
              <p className="text-[10px] text-muted-foreground">เป้าหมาย ณ อายุ {retireAge} ปี</p>
              <p className="text-base font-black tabular-nums text-blue-600 dark:text-blue-400 sm:text-xl">
                ฿{Math.round(main.targetCorpus).toLocaleString()}
              </p>
              <p className="text-[10px] text-muted-foreground tabular-nums">
                ส่วนต่างต้องใช้ ฿{netMonthlyNeed.toLocaleString()}/ด.
              </p>
            </div>
            <div className={cn("rounded-xl border p-2.5", isOnTrack ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5")}>
              <p className="text-[10px] text-muted-foreground">พยากรณ์ ณ อายุ {retireAge} ปี</p>
              <p className={cn("text-base font-black tabular-nums sm:text-xl", isOnTrack ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>
                ฿{Math.round(main.corpusAtRetirement).toLocaleString()}
              </p>
              <p className={cn("text-[10px] font-semibold tabular-nums", isOnTrack ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>
                {isOnTrack
                  ? `เกินเป้า ฿${Math.round(main.corpusAtRetirement - main.targetCorpus).toLocaleString()}`
                  : `ขาดอีก ฿${Math.round(main.targetCorpus - main.corpusAtRetirement).toLocaleString()}`}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Input Panel */}
        <div className="lg:col-span-1">
          <Card className="glass-card border-indigo-500/20 shadow-sm">
            <CardHeader className="pb-3 pt-4 px-4">
              <CardTitle className="text-base">ตัวแปรการคำนวณ</CardTitle>
              <CardDescription className="text-xs">บันทึกอัตโนมัติในเครื่องนี้</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 px-4 pb-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <Label className="text-xs">อายุเกษียณ</Label>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{retireAge}</span>
                  </div>
                  <input
                    type="range"
                    className="w-full accent-indigo-500"
                    min={currentAge + 1}
                    max={80}
                    step={1}
                    value={retireAge}
                    onChange={(e) => setRetireAge(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <Label className="text-xs">อายุขัย</Label>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{lifeExpectancy}</span>
                  </div>
                  <input
                    type="range"
                    className="w-full accent-indigo-500"
                    min={retireAge + 1}
                    max={120}
                    step={1}
                    value={lifeExpectancy}
                    onChange={(e) => setLifeExpectancy(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">ค่าใช้จ่าย/เดือน (฿)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={monthlyExpense}
                    onChange={(e) => setMonthlyExpense(Number(e.target.value))}
                    className="text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">บำนาญข้าราชการ/ด. (฿)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={monthlyPension}
                    onChange={(e) => setMonthlyPension(Number(e.target.value))}
                    placeholder="เช่น 20000"
                    className="text-sm tabular-nums"
                  />
                </div>
              </div>

              {monthlyPension > 0 && (
                <div className="rounded-lg bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                  เงินก้อนต้องครอบคลุมส่วนต่าง: <strong>฿{netMonthlyNeed.toLocaleString()}/เดือน</strong>
                  {netMonthlyNeed === 0 ? " (บำนาญครอบคลุมทั้งหมดแล้ว 🎉)" : ""}
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">ออม/ลงทุนเพิ่มต่อเดือน (฿)</Label>
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                  className="text-sm tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-border/50 pt-3">
                <div className="space-y-1">
                  <Label className="text-xs">ผลตอบแทน/ปี (%)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    value={returnRate}
                    onChange={(e) => setReturnRate(Number(e.target.value))}
                    className="text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">เงินเฟ้อ/ปี (%)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    value={inflationRate}
                    onChange={(e) => setInflationRate(Number(e.target.value))}
                    className="text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* 4% Rule Toggle (working!) */}
              <div className="space-y-1.5 rounded-xl border border-dashed border-indigo-500/30 bg-indigo-500/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  <Zap className="h-3.5 w-3.5" /> กฎ 4% (ถอนใช้ไม่หมดใน 30+ ปี)
                </div>
                <p className="text-xs font-bold tabular-nums">
                  เป้าหมายกฎ 4%: ฿{Math.round(corpus4pct).toLocaleString()}
                </p>
                <Button
                  type="button"
                  variant={use4PctTarget ? "default" : "outline"}
                  size="sm"
                  className={cn(
                    "h-8 w-full text-xs",
                    use4PctTarget
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                  )}
                  onClick={() => setUse4PctTarget((v) => !v)}
                >
                  {use4PctTarget ? "กำลังใช้เป้าหมายกฎ 4% (แตะเพื่อสลับกลับ)" : "ใช้ค่านี้เป็นเป้าหมาย"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Chart & Action Plan */}
        <div className="space-y-4 lg:col-span-2">
          {crossoverPoint && (
            <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/20 bg-violet-500/5 p-3.5">
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
              <div className="text-xs">
                <p className="font-semibold text-violet-700 dark:text-violet-400">
                  จุดอิสรภาพทางการเงิน — อายุ {crossoverPoint} ปี
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  ผลตอบแทนพอร์ต{monthlyPension > 0 ? " + บำนาญ" : ""}จะครอบคลุมค่าใช้จ่าย ฿{monthlyExpense.toLocaleString()}/เดือน ได้เองตั้งแต่อายุนี้
                </p>
              </div>
            </div>
          )}

          {!isOnTrack && gap > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3.5">
              <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="text-xs">
                <h4 className="font-bold text-amber-800 dark:text-amber-400">คำแนะนำเพื่อเข้าเป้า</h4>
                <p className="mt-0.5 text-amber-700/90 dark:text-amber-300/90">
                  ควรออม/ลงทุนเพิ่มอีก{" "}
                  <strong className="tabular-nums text-amber-700 dark:text-amber-300">
                    ฿{Math.round(gap).toLocaleString()}/เดือน
                  </strong>{" "}
                  (รวมเป็น ฿{Math.round(main.requiredMonthly).toLocaleString()}/เดือน) หรือปรับลดค่าใช้จ่าย/ยืดอายุเกษียณ
                </p>
              </div>
            </div>
          )}

          <Card className="glass-card shadow-sm">
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-base">กราฟเติบโตของเงินเกษียณ</CardTitle>
              <CardDescription className="text-xs">
                เส้นประน้ำเงิน = เป้าหมาย · เส้นประม่วง = จุดเกษียณ (อายุ {retireAge} ปี)
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[260px] px-2 pb-4 sm:h-[300px] sm:px-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={main.trajectoryData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorProjected" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isOnTrack ? "#10b981" : "#f59e0b"} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={isOnTrack ? "#10b981" : "#f59e0b"} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted/30" />
                  <XAxis dataKey="age" tick={{ fontSize: 11 }} tickMargin={6} minTickGap={15} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) =>
                      v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1000)}k`
                    }
                  />
                  <RechartsTooltip
                    formatter={(value: any) => [`฿${Math.round(value as number).toLocaleString()}`, "ยอดเงินสะสม"]}
                    labelFormatter={(label) => `อายุ ${label} ปี`}
                    contentStyle={{ borderRadius: "10px", fontSize: "12px" }}
                  />
                  <ReferenceLine x={retireAge} stroke="#6366f1" strokeDasharray="4 3" strokeWidth={1.5} />
                  {crossoverPoint && (
                    <ReferenceLine x={crossoverPoint} stroke="#a855f7" strokeDasharray="4 3" strokeWidth={1.5} />
                  )}
                  <ReferenceLine y={main.targetCorpus} stroke="#3b82f6" strokeDasharray="4 3" strokeWidth={1.5} />
                  <Area
                    type="monotone"
                    dataKey="projected"
                    stroke={isOnTrack ? "#10b981" : "#f59e0b"}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorProjected)"
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Collapsible 3 Scenario Comparison */}
      <Card className="glass-card overflow-hidden border-slate-500/20 shadow-sm">
        <button
          type="button"
          onClick={() => setShowScenarios((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-foreground transition hover:bg-muted/30"
        >
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 text-slate-500" />
            เปรียบเทียบ 3 สถานการณ์ผลตอบแทน (5% / 7% / 10%)
          </span>
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", showScenarios && "rotate-180")} />
        </button>

        {showScenarios && (
          <CardContent className="space-y-4 border-t border-border/50 p-4">
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scenarioBarData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted/30" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) =>
                      v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1000)}k`
                    }
                  />
                  <RechartsTooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
                    formatter={(v: any, name: any) => [`฿${Number(v).toLocaleString()}`, name]}
                    contentStyle={{ borderRadius: "10px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="เงินก้อนที่จะมี" radius={[6, 6, 0, 0]} fill="#6366f1" />
                  <Bar dataKey="เป้าหมาย" radius={[6, 6, 0, 0]} fill="#3b82f625" stroke="#3b82f6" strokeWidth={1.5} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {scenarios.map((s) => {
                const ok = s.result.corpusAtRetirement >= main.targetCorpus
                return (
                  <div
                    key={s.label}
                    className={cn(
                      "rounded-xl border p-3",
                      ok ? "border-emerald-500/20 bg-emerald-500/5" : "border-rose-500/20 bg-rose-500/5"
                    )}
                  >
                    <p className="text-xs font-semibold" style={{ color: s.color }}>{s.label}</p>
                    <p className="mt-0.5 text-lg font-black tabular-nums">
                      ฿{Math.round(s.result.corpusAtRetirement).toLocaleString()}
                    </p>
                    <p className={cn("mt-0.5 text-[11px] font-semibold tabular-nums", ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500")}>
                      {ok
                        ? `✓ เกินเป้า ฿${Math.round(s.result.corpusAtRetirement - main.targetCorpus).toLocaleString()}`
                        : `✗ ขาดอีก ฿${Math.round(main.targetCorpus - s.result.corpusAtRetirement).toLocaleString()}`}
                    </p>
                  </div>
                )
              })}
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  )
}
