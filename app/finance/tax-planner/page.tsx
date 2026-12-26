"use client"

import { useState, useEffect, useMemo } from "react"
import { calculateTax, TAX_BRACKETS } from "@/lib/calculators/tax"
import { TaxProfileData } from "@/types/tax"
import { formatCurrency } from "@/lib/utils"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { Calculator, Save, TrendingDown, TrendingUp, Info, Shield, PiggyBank, Briefcase, Landmark, Home, Heart, GraduationCap, HeartPulse, Target, Sparkles, Loader2, ChevronDown } from "lucide-react"
import { TaxWaterfall } from "@/components/charts/TaxWaterfall"
import { toast } from "sonner"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts"

const THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

type YearlyIncomeRow = {
  year: number
  estimatedIncome: number
  actualIncome: number
  salaryQ1?: number
  salaryMid?: number
  salaryQ4?: number
  extraIncome?: number
  monthlyActual?: number[]
  gpf: number
  growthPct: number | null
}

const defaultProfile: TaxProfileData = {
  year: new Date().getFullYear(),
  estimatedIncome: 600000,
  bonus: 0,
  hasSpouse: false,
  childrenCount: 0,
  parentsCount: 0,
  providentFund: 0,
  lifeInsurance: 0,
  healthInsurance: 0,
  pensionInsurance: 0,
  ssf: 0,
  rmf: 0,
  thaiEsg: 0,
  socialSecurity: 0,
  homeLoanInterest: 0,
  donations: 0,
  eduDonations: 0,
  otherDeductions: 0,
}

export default function TaxPlannerPage() {
  const [profile, setProfile] = useState<TaxProfileData>(defaultProfile)
  const [actualInvestments, setActualInvestments] = useState<{gpf: number, ssf: number, rmf: number, thaiEsg: number} | null>(null)
  const [yearlyHistory, setYearlyHistory] = useState<YearlyIncomeRow[]>([])
  const [expandedYear, setExpandedYear] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString())
  const [salaryQ1, setSalaryQ1] = useState<string>("") // ม.ค.–มี.ค. (3 เดือน)
  const [salaryMid, setSalaryMid] = useState<string>("") // เม.ย.–ก.ย. (6 เดือน)
  const [salaryQ4, setSalaryQ4] = useState<string>("") // ต.ค.–ธ.ค. (3 เดือน)
  const [extraIncome, setExtraIncome] = useState<string>("0")

  const calcCivilBreakdown = (q1Str: string, midStr: string, q4Str: string, extraStr: string) => {
    const m1 = Number(q1Str) || 0
    const m2 = Number(midStr) || 0
    const m3 = Number(q4Str) || 0
    const extra = Number(extraStr) || 0
    const pctApr = m1 > 0 && m2 > 0 ? Math.round(((m2 - m1) / m1) * 10000) / 100 : null
    const pctOct = m2 > 0 && m3 > 0 ? Math.round(((m3 - m2) / m2) * 10000) / 100 : null
    const pctYear = m1 > 0 && m3 > 0 ? Math.round(((m3 - m1) / m1) * 10000) / 100 : null
    const total = Math.round((m1 * 3 + m2 * 6 + m3 * 3 + extra) * 100) / 100
    return { m1, m2, m3, extra, pctApr, pctOct, pctYear, total }
  }

  const applyCivilSalary = (q1Str: string, midStr: string, q4Str: string, extraStr: string) => {
    const { total } = calcCivilBreakdown(q1Str, midStr, q4Str, extraStr)
    setProfile((prev) => ({ ...prev, estimatedIncome: total }))
  }

  const salaryBreakdown = useMemo(
    () => calcCivilBreakdown(salaryQ1, salaryMid, salaryQ4, extraIncome),
    [salaryQ1, salaryMid, salaryQ4, extraIncome]
  )

  const fetchTaxData = (year: string) => {
    setIsLoading(true)
    fetch('/api/finance/tax?year=' + year, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok || data.error) {
          toast.error(data.error || "โหลดข้อมูลภาษีไม่สำเร็จ")
          setIsLoading(false)
          return
        }
        const loaded = data.profile
          ? { ...defaultProfile, ...data.profile, socialSecurity: 0 }
          : { ...defaultProfile, ...data, socialSecurity: 0 }
        setProfile(loaded)
        const hasBreakdown =
          Number(loaded.salaryQ1 || 0) > 0 ||
          Number(loaded.salaryMid || 0) > 0 ||
          Number(loaded.salaryQ4 || 0) > 0
        if (hasBreakdown) {
          setSalaryQ1(Number(loaded.salaryQ1) > 0 ? String(loaded.salaryQ1) : "")
          setSalaryMid(Number(loaded.salaryMid) > 0 ? String(loaded.salaryMid) : "")
          setSalaryQ4(Number(loaded.salaryQ4) > 0 ? String(loaded.salaryQ4) : "")
          setExtraIncome(Number(loaded.extraIncome || 0) > 0 ? String(loaded.extraIncome) : "0")
        } else {
          const monthlyAvg = loaded.estimatedIncome > 0 ? Math.round((loaded.estimatedIncome / 12) * 100) / 100 : 0
          const initVal = monthlyAvg > 0 ? String(monthlyAvg) : ""
          setSalaryQ1(initVal)
          setSalaryMid(initVal)
          setSalaryQ4(initVal)
          setExtraIncome("0")
        }
        if (data.actualInvestments) {
          setActualInvestments(data.actualInvestments)
        } else {
          setActualInvestments(null)
        }
        if (Array.isArray(data.yearlyHistory)) {
          setYearlyHistory(data.yearlyHistory)
        }
        setIsLoading(false)
      })
      .catch(() => {
        toast.error("โหลดข้อมูลภาษีไม่สำเร็จ")
        setIsLoading(false)
      })
  }

  useEffect(() => {
    fetchTaxData(selectedYear)
  }, [selectedYear])

  // Calculate current tax
  const taxResult = useMemo(() => calculateTax(profile), [profile])

  // Calculate "Base" tax (if we didn't buy any optional deductions)
  const baseProfile = useMemo(() => ({
    ...profile,
    ssf: 0, rmf: 0, thaiEsg: 0, lifeInsurance: 0, healthInsurance: 0, pensionInsurance: 0,
    donations: 0, eduDonations: 0
  }), [profile])
  const baseTaxResult = useMemo(() => calculateTax(baseProfile), [baseProfile])

  // Tax saved by current inputs
  const taxSaved = Math.max(0, baseTaxResult.taxAmount - taxResult.taxAmount)

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const res = await fetch('/api/finance/tax', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...profile,
          year: Number(selectedYear),
          salaryQ1: Number(salaryQ1) || 0,
          salaryMid: Number(salaryMid) || 0,
          salaryQ4: Number(salaryQ4) || 0,
          extraIncome: Number(extraIncome) || 0,
          socialSecurity: 0,
        })
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(payload?.error || "บันทึกแผนภาษีไม่สำเร็จ")
        return
      }
      toast.success("บันทึกแผนภาษีเรียบร้อยแล้ว")
      fetchTaxData(selectedYear)
    } catch {
      toast.error("เชื่อมต่อไม่สำเร็จ")
    } finally {
      setIsSaving(false)
    }
  }

  const handleChange = (field: keyof TaxProfileData, value: number | boolean) => {
    setProfile(prev => ({ ...prev, [field]: typeof value === 'number' && !Number.isFinite(value) ? 0 : value }))
  }

  const extractSliderVal = (v: unknown) =>
    Array.isArray(v) ? Number(v[0]) || 0 : Number(v) || 0

  const handleUseActual = (field: 'gpf' | 'ssf' | 'rmf' | 'thaiEsg') => {
    if (!actualInvestments) return
    if (field === 'gpf') {
      handleChange('providentFund', actualInvestments.gpf)
    } else {
      handleChange(field, actualInvestments[field])
    }
  }

  if (isLoading && profile.estimatedIncome === defaultProfile.estimatedIncome) {
    return <div className="p-8 flex justify-center items-center h-full"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
  }

  // Bracket visualization
  const currentBracketIndex = TAX_BRACKETS.findIndex(b => b.rate * 100 === taxResult.marginalTaxRate)
  const nextBracket = TAX_BRACKETS[currentBracketIndex + 1]
  const currentBracket = TAX_BRACKETS[currentBracketIndex]
  
  // Calculate progress within the current bracket
  let bracketProgress = 0;
  if (currentBracket && nextBracket) {
    const bracketSize = (currentBracket.max ?? Infinity) - currentBracket.min;
    const amountInBracket = taxResult.netIncome - currentBracket.min;
    bracketProgress = Math.min(100, Math.max(0, (amountInBracket / bracketSize) * 100));
  } else if (!nextBracket) {
    bracketProgress = 100; // Top bracket
  }

  const currentYear = new Date().getFullYear()

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header (1 row on mobile) */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <Calculator className="h-5 w-5 shrink-0 text-emerald-500 sm:h-6 sm:w-6" />
            <span className="truncate">วางแผนภาษี</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            คำนวณและวางแผนลดหย่อนภาษีสำหรับข้าราชการ (กบข. · RMF · Thai ESG · ประกัน)
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <select
            aria-label="เลือกปีภาษี"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 sm:text-sm"
          >
            <option value={String(currentYear - 1)}>ปี {currentYear - 1 + 543}</option>
            <option value={String(currentYear)}>ปี {currentYear + 543}</option>
            <option value={String(currentYear + 1)}>ปี {currentYear + 1 + 543}</option>
          </select>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className="h-9 gap-1.5 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>{isSaving ? "กำลังบันทึก" : "บันทึก"}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left Column: Simulator Inputs (below summary on mobile) */}
        <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 space-y-4">
          <Tabs defaultValue="income" className="w-full flex flex-col gap-3">
            <TabsList className="grid w-full grid-cols-4 bg-secondary/60 p-1 rounded-xl">
              <TabsTrigger value="income" className="rounded-lg px-1 py-1.5 text-[11px] sm:text-xs font-semibold data-[state=active]:bg-background data-[state=active]:shadow-sm">รายได้</TabsTrigger>
              <TabsTrigger value="investments" className="rounded-lg px-1 py-1.5 text-[11px] sm:text-xs font-semibold data-[state=active]:bg-background data-[state=active]:shadow-sm">กบข./ลงทุน</TabsTrigger>
              <TabsTrigger value="insurance" className="rounded-lg px-1 py-1.5 text-[11px] sm:text-xs font-semibold data-[state=active]:bg-background data-[state=active]:shadow-sm">ประกัน</TabsTrigger>
              <TabsTrigger value="other" className="rounded-lg px-1 py-1.5 text-[11px] sm:text-xs font-semibold data-[state=active]:bg-background data-[state=active]:shadow-sm">อื่นๆ</TabsTrigger>
            </TabsList>
            
            <div className="border rounded-2xl bg-card/70 backdrop-blur-sm p-1 shadow-sm">
              {/* INCOME TAB */}
              <TabsContent value="income" className="p-4 sm:p-5 space-y-5 mt-0 focus-visible:outline-none">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <Briefcase className="w-4 h-4 text-blue-500" />
                    <h3 className="text-sm sm:text-base font-semibold">รายได้ประเมินทั้งปี</h3>
                  </div>
                  <div className="space-y-3 rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        กรอกเงินเดือนจริงตามปีภาษี (ม.ค.–ธ.ค.) — คำนวณ % ให้อัตโนมัติ
                      </p>
                      {salaryBreakdown.pctYear !== null && salaryBreakdown.pctYear !== 0 && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${salaryBreakdown.pctYear > 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300"}`}>
                          ทั้งปี {salaryBreakdown.pctYear > 0 ? "+" : ""}{salaryBreakdown.pctYear.toFixed(2)}%
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] sm:text-[11px] text-muted-foreground whitespace-nowrap">ม.ค.–มี.ค. (×3)</Label>
                        <Input
                          type="number"
                          step="0.001"
                          min="0"
                          placeholder="20280"
                          className="bg-background px-2 text-xs sm:text-sm tabular-nums"
                          value={salaryQ1}
                          onChange={(e) => {
                            const v = e.target.value
                            setSalaryQ1(v)
                            applyCivilSalary(v, salaryMid, salaryQ4, extraIncome)
                          }}
                        />
                        <p className="text-[10px] text-muted-foreground">ฐานเดิม</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] sm:text-[11px] text-muted-foreground whitespace-nowrap">เม.ย.–ก.ย. (×6)</Label>
                        <Input
                          type="number"
                          step="0.001"
                          min="0"
                          placeholder="20880"
                          className="bg-background px-2 text-xs sm:text-sm tabular-nums"
                          value={salaryMid}
                          onChange={(e) => {
                            const v = e.target.value
                            setSalaryMid(v)
                            applyCivilSalary(salaryQ1, v, salaryQ4, extraIncome)
                          }}
                        />
                        <p className={`text-[10px] font-semibold tabular-nums ${salaryBreakdown.pctApr && salaryBreakdown.pctApr > 0 ? "text-emerald-600 dark:text-emerald-400" : salaryBreakdown.pctApr && salaryBreakdown.pctApr < 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}>
                          {salaryBreakdown.pctApr !== null ? `${salaryBreakdown.pctApr >= 0 ? "+" : ""}${salaryBreakdown.pctApr.toFixed(2)}%` : "—"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] sm:text-[11px] text-muted-foreground whitespace-nowrap">ต.ค.–ธ.ค. (×3)</Label>
                        <Input
                          type="number"
                          step="0.001"
                          min="0"
                          placeholder="21500"
                          className="bg-background px-2 text-xs sm:text-sm tabular-nums"
                          value={salaryQ4}
                          onChange={(e) => {
                            const v = e.target.value
                            setSalaryQ4(v)
                            applyCivilSalary(salaryQ1, salaryMid, v, extraIncome)
                          }}
                        />
                        <p className={`text-[10px] font-semibold tabular-nums ${salaryBreakdown.pctOct && salaryBreakdown.pctOct > 0 ? "text-emerald-600 dark:text-emerald-400" : salaryBreakdown.pctOct && salaryBreakdown.pctOct < 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}>
                          {salaryBreakdown.pctOct !== null ? `${salaryBreakdown.pctOct >= 0 ? "+" : ""}${salaryBreakdown.pctOct.toFixed(2)}%` : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">รายได้อื่น / เงินตกเบิกทั้งปี (ไม่บังคับ)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        min="0"
                        placeholder="0"
                        className="bg-background text-sm tabular-nums"
                        value={extraIncome}
                        onChange={(e) => {
                          const v = e.target.value
                          setExtraIncome(v)
                          applyCivilSalary(salaryQ1, salaryMid, salaryQ4, v)
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs sm:text-sm font-medium">รวมเงินเดือน + รายได้ทั้งปี (บาท)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">฿</span>
                      <Input 
                        type="number"
                        step="0.001"
                        className="pl-8 text-base font-semibold tabular-nums"
                        value={profile.estimatedIncome} 
                        onChange={(e) => handleChange('estimatedIncome', Number(e.target.value))} 
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">ข้าราชการไม่มีประกันสังคม — ระบบตั้งค่าประกันสังคมเป็น 0 ให้อัตโนมัติ</p>
                  </div>

                  <div className="flex items-center gap-2 pb-2 border-b pt-2">
                    <HeartPulse className="w-4 h-4 text-rose-500" />
                    <h3 className="text-sm sm:text-base font-semibold">ลดหย่อนครอบครัว</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex items-center justify-between sm:flex-col sm:items-start sm:gap-3 bg-secondary/30 p-3.5 rounded-xl">
                      <Label className="text-xs sm:text-sm font-medium">คู่สมรสไม่มีรายได้</Label>
                      <Switch 
                        checked={profile.hasSpouse} 
                        onCheckedChange={(v) => handleChange('hasSpouse', v)} 
                      />
                    </div>
                    <div className="space-y-1.5 bg-secondary/30 p-3.5 rounded-xl">
                      <Label className="text-xs sm:text-sm font-medium">บุตร (คนละ 30,000)</Label>
                      <Input 
                        type="number" 
                        min="0"
                        value={profile.childrenCount} 
                        onChange={(e) => handleChange('childrenCount', Number(e.target.value))} 
                      />
                    </div>
                    <div className="space-y-1.5 bg-secondary/30 p-3.5 rounded-xl">
                      <Label className="text-xs sm:text-sm font-medium">บิดามารดา (คนละ 30,000)</Label>
                      <Input 
                        type="number" 
                        min="0"
                        value={profile.parentsCount} 
                        onChange={(e) => handleChange('parentsCount', Number(e.target.value))} 
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* INVESTMENTS TAB */}
              <TabsContent value="investments" className="p-4 sm:p-5 space-y-5 mt-0 focus-visible:outline-none">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <TrendingDown className="w-4 h-4 text-emerald-500" />
                  <h3 className="text-sm sm:text-base font-semibold">กลุ่มเกษียณ &amp; กองทุน (รวมไม่เกิน 500,000)</h3>
                </div>
                
                <div className="space-y-4">
                  {/* GPF (uses providentFund column — no migration required) */}
                  <div className="space-y-3 bg-emerald-500/5 p-3.5 rounded-xl border border-emerald-500/20">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <Label className="text-sm font-semibold">กบข. (กองทุนบำเหน็จบำนาญข้าราชการ)</Label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">สะสมภาคบังคับ 3% + ออมเพิ่ม (สูงสุด 30% ของเงินได้)</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(profile.providentFund)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Slider 
                        className="flex-1"
                        value={[profile.providentFund]} 
                        max={Math.min(500000, Math.round(taxResult.totalIncome * 0.3))} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('providentFund', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number"
                        step="0.001"
                        className="w-28 text-right text-sm tabular-nums" 
                        value={profile.providentFund} 
                        onChange={(e) => handleChange('providentFund', Number(e.target.value))} 
                      />
                    </div>
                    {actualInvestments?.gpf ? (
                      <div className="flex items-center justify-between gap-2 bg-emerald-500/10 px-3 py-1.5 rounded-lg">
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">ตรวจพบยอด กบข.: {formatCurrency(actualInvestments.gpf)}</span>
                        <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => handleUseActual('gpf')}>ใช้ค่านี้</Button>
                      </div>
                    ) : null}
                  </div>

                  {/* SSF (expired from tax year 2025 / 2568 onwards) */}
                  {Number(selectedYear) < 2025 && (
                  <div className="space-y-3 bg-secondary/20 p-3.5 rounded-xl border border-secondary/50">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <Label className="text-sm font-semibold">กองทุน SSF</Label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">เพดาน 30% ไม่เกิน 200,000 (*หมดสิทธิซื้อเพิ่มตั้งแต่ปีภาษี 2568)</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(profile.ssf)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Slider 
                        className="flex-1"
                        value={[profile.ssf]} 
                        max={Math.min(200000, taxResult.totalIncome * 0.3)} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('ssf', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number"
                        step="0.001"
                        className="w-28 text-right text-sm tabular-nums" 
                        value={profile.ssf} 
                        onChange={(e) => handleChange('ssf', Number(e.target.value))} 
                      />
                    </div>
                    {actualInvestments?.ssf ? (
                      <div className="flex items-center justify-between gap-2 bg-emerald-500/10 px-3 py-1.5 rounded-lg">
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">ตรวจพบการลงทุนจริง: {formatCurrency(actualInvestments.ssf)}</span>
                        <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => handleUseActual('ssf')}>ใช้ค่านี้</Button>
                      </div>
                    ) : null}
                  </div>
                  )}

                  {/* RMF */}
                  <div className="space-y-3 bg-secondary/20 p-3.5 rounded-xl border border-secondary/50">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <Label className="text-sm font-semibold">กองทุน RMF</Label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">เพดาน: 30% ของรายได้ ไม่เกิน 500,000</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(profile.rmf)}
                      </span>
                    </div>
                    {Math.min(500000, taxResult.totalIncome * 0.3) - profile.rmf > 0 && (
                      <div className="flex items-start gap-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-3 py-2 rounded-lg border border-emerald-500/20 text-[11px]">
                        <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>ซื้อเพิ่มได้อีก <strong>{formatCurrency(Math.min(500000, taxResult.totalIncome * 0.3) - profile.rmf)}</strong> (ช่วยประหยัดภาษีเพิ่ม <strong>{formatCurrency((Math.min(500000, taxResult.totalIncome * 0.3) - profile.rmf) * (taxResult.marginalTaxRate / 100))}</strong>)</span>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <Slider 
                        className="flex-1"
                        value={[profile.rmf]} 
                        max={Math.min(500000, taxResult.totalIncome * 0.3)} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('rmf', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number"
                        step="0.001"
                        className="w-28 text-right text-sm tabular-nums" 
                        value={profile.rmf} 
                        onChange={(e) => handleChange('rmf', Number(e.target.value))} 
                      />
                    </div>
                    {actualInvestments?.rmf ? (
                      <div className="flex items-center justify-between gap-2 bg-emerald-500/10 px-3 py-1.5 rounded-lg">
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">ตรวจพบการลงทุนจริง: {formatCurrency(actualInvestments.rmf)}</span>
                        <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => handleUseActual('rmf')}>ใช้ค่านี้</Button>
                      </div>
                    ) : null}
                  </div>
                  
                  {/* Thai ESG */}
                  <div className="flex items-center gap-2 pb-2 border-b pt-2">
                    <Landmark className="w-4 h-4 text-indigo-500" />
                    <h3 className="text-sm sm:text-base font-semibold">กองทุน Thai ESG (แยกเพดานต่างหาก)</h3>
                  </div>
                  <div className="space-y-3 bg-indigo-500/5 p-3.5 rounded-xl border border-indigo-500/20">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <Label className="text-sm font-semibold">Thai ESG</Label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">เพดาน: 30% ของรายได้ ไม่เกิน 300,000</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(profile.thaiEsg)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Slider 
                        className="flex-1"
                        value={[profile.thaiEsg]} 
                        max={Math.min(300000, taxResult.totalIncome * 0.3)} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('thaiEsg', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number"
                        step="0.001"
                        className="w-28 text-right text-sm tabular-nums" 
                        value={profile.thaiEsg} 
                        onChange={(e) => handleChange('thaiEsg', Number(e.target.value))} 
                      />
                    </div>
                    {actualInvestments?.thaiEsg ? (
                      <div className="flex items-center justify-between gap-2 bg-indigo-500/10 px-3 py-1.5 rounded-lg">
                        <span className="text-[11px] text-indigo-700 dark:text-indigo-400">ตรวจพบการลงทุนจริง: {formatCurrency(actualInvestments.thaiEsg)}</span>
                        <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => handleUseActual('thaiEsg')}>ใช้ค่านี้</Button>
                      </div>
                    ) : null}
                  </div>

                </div>
              </TabsContent>

              {/* INSURANCE TAB */}
              <TabsContent value="insurance" className="p-6 space-y-8 mt-0 focus-visible:outline-none">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <Shield className="w-5 h-5 text-violet-500" />
                  <h3 className="text-lg font-semibold">ประกันชีวิตและสุขภาพ (สูงสุด 100,000)</h3>
                </div>
                
                <div className="space-y-8">
                  {/* Life Insurance */}
                  <div className="space-y-4 bg-secondary/20 p-4 rounded-xl border border-secondary/50">
                    <div className="flex justify-between items-center">
                      <div>
                        <Label className="text-base font-semibold">ประกันชีวิตทั่วไป</Label>
                        <p className="text-xs text-muted-foreground mt-1">สูงสุด 100,000 บาท</p>
                      </div>
                      <span className="text-lg font-mono font-medium text-violet-600 dark:text-violet-400">
                        {formatCurrency(profile.lifeInsurance)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Slider 
                        className="flex-1"
                        value={[profile.lifeInsurance]} 
                        max={100000} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('lifeInsurance', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number" 
                        className="w-28 text-right font-mono" 
                        value={profile.lifeInsurance} 
                        onChange={(e) => handleChange('lifeInsurance', Number(e.target.value))} 
                      />
                    </div>
                  </div>

                  {/* Health Insurance */}
                  <div className="space-y-4 bg-secondary/20 p-4 rounded-xl border border-secondary/50">
                    <div className="flex justify-between items-center">
                      <div>
                        <Label className="text-base font-semibold">ประกันสุขภาพ</Label>
                        <p className="text-xs text-muted-foreground mt-1">สูงสุด 25,000 บาท</p>
                      </div>
                      <span className="text-lg font-mono font-medium text-violet-600 dark:text-violet-400">
                        {formatCurrency(profile.healthInsurance)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Slider 
                        className="flex-1"
                        value={[profile.healthInsurance]} 
                        max={25000} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('healthInsurance', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number" 
                        className="w-28 text-right font-mono" 
                        value={profile.healthInsurance} 
                        onChange={(e) => handleChange('healthInsurance', Number(e.target.value))} 
                      />
                    </div>
                  </div>

                  {/* Pension Insurance */}
                  <div className="flex items-center gap-2 pb-2 border-b pt-4">
                    <PiggyBank className="w-5 h-5 text-orange-500" />
                    <h3 className="text-lg font-semibold">ประกันชีวิตแบบบำนาญ</h3>
                  </div>
                  <div className="space-y-4 bg-orange-500/5 p-4 rounded-xl border border-orange-500/20">
                    <div className="flex justify-between items-center">
                      <div>
                        <Label className="text-base font-semibold">ประกันบำนาญ</Label>
                        <p className="text-xs text-muted-foreground mt-1">เพดาน: 15% ของรายได้ ไม่เกิน 200,000</p>
                      </div>
                      <span className="text-lg font-mono font-medium text-orange-600 dark:text-orange-400">
                        {formatCurrency(profile.pensionInsurance)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Slider 
                        className="flex-1"
                        value={[profile.pensionInsurance]} 
                        max={Math.min(200000, taxResult.totalIncome * 0.15)} 
                        step={100} 
                        onValueChange={(v: any) => handleChange('pensionInsurance', extractSliderVal(v))} 
                      />
                      <Input 
                        type="number" 
                        className="w-28 text-right font-mono" 
                        value={profile.pensionInsurance} 
                        onChange={(e) => handleChange('pensionInsurance', Number(e.target.value))} 
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* OTHER DEDUCTIONS TAB */}
              <TabsContent value="other" className="p-6 space-y-8 mt-0 focus-visible:outline-none">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <Home className="w-5 h-5 text-amber-500" />
                  <h3 className="text-lg font-semibold">ลดหย่อนอสังหาฯ และเงินบริจาค</h3>
                </div>

                <div className="space-y-6">
                  {/* Home Loan Interest */}
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <Label className="text-sm font-medium flex items-center gap-2">ดอกเบี้ยกู้ยืมเพื่อที่อยู่อาศัย</Label>
                      <span className="text-xs text-muted-foreground">สูงสุด 100,000</span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">฿</span>
                      <Input 
                        type="number" 
                        className="pl-8 text-lg bg-secondary/20"
                        value={profile.homeLoanInterest} 
                        onChange={(e) => handleChange('homeLoanInterest', Number(e.target.value))} 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Education/Hospital Donations */}
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <Label className="text-sm font-medium flex items-center gap-2"><GraduationCap className="w-4 h-4 text-rose-500"/> บริจาค การศึกษา/พยาบาล/กีฬา</Label>
                      </div>
                      <p className="text-xs text-muted-foreground">ลดหย่อนได้ 2 เท่า (ไม่เกิน 10% ของเงินได้สุทธิ)</p>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-muted-foreground">฿</span>
                        <Input 
                          type="number" 
                          className="pl-8 bg-secondary/20"
                          value={profile.eduDonations} 
                          onChange={(e) => handleChange('eduDonations', Number(e.target.value))} 
                        />
                      </div>
                    </div>

                    {/* Normal Donations */}
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <Label className="text-sm font-medium flex items-center gap-2"><Heart className="w-4 h-4 text-rose-500"/> บริจาคทั่วไป</Label>
                      </div>
                      <p className="text-xs text-muted-foreground">ลดหย่อนได้ตามจ่ายจริง (ไม่เกิน 10% ของเงินได้สุทธิ)</p>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-muted-foreground">฿</span>
                        <Input 
                          type="number" 
                          className="pl-8 bg-secondary/20"
                          value={profile.donations} 
                          onChange={(e) => handleChange('donations', Number(e.target.value))} 
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border/50">
                    <Label className="text-sm font-medium">ลดหย่อนอื่นๆ (เช่น ช้อปดีมีคืน, ท่องเที่ยวเมืองรอง)</Label>
                    <div className="relative mt-2">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">฿</span>
                      <Input 
                        type="number" 
                        className="pl-8"
                        value={profile.otherDeductions} 
                        onChange={(e) => handleChange('otherDeductions', Number(e.target.value))} 
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>

        {/* Right Column: Dashboard Results (on top on mobile) */}
        <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 relative">
          <div className="lg:sticky lg:top-24 space-y-4">
            
            {/* Main Result Card */}
            <Card className="border-none shadow-lg bg-gradient-to-br from-card to-card/50 overflow-hidden">
              <div className="absolute top-0 right-0 p-32 bg-primary/5 rounded-full blur-3xl -z-10 pointer-events-none" />
              <CardHeader className="pb-2 pt-4 px-4 border-b border-border/50">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Calculator className="w-4 h-4 text-primary" />
                  สรุปภาษี (ปี {Number(selectedYear) + 543})
                </CardTitle>
                <CardDescription className="text-xs">คำนวณแบบ Real-time (ไม่รวมประกันสังคม)</CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-gradient-to-br from-red-500/10 to-orange-500/10 border border-red-500/20 text-center">
                    <p className="text-[11px] font-medium text-red-600/80 dark:text-red-400/80">ภาษีที่ต้องจ่าย</p>
                    <p className="mt-0.5 text-lg sm:text-2xl font-black text-red-600 dark:text-red-400 tabular-nums">
                      {formatCurrency(taxResult.taxAmount)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">ประหยัดภาษีได้</p>
                    <p className="mt-0.5 text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-500 tabular-nums">
                      +{formatCurrency(taxSaved)}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">เงินได้สุทธิ</span>
                    <span className="font-semibold">{formatCurrency(taxResult.netIncome)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">รวมค่าลดหย่อนทั้งหมด</span>
                    <span className="font-semibold text-emerald-500">-{formatCurrency(taxResult.totalDeductions)}</span>
                  </div>
                </div>

                <TaxWaterfall 
                  totalIncome={taxResult.totalIncome}
                  totalDeductions={taxResult.totalDeductions}
                  netIncome={taxResult.netIncome}
                  taxAmount={taxResult.taxAmount}
                />

                {/* Marginal Tax Bracket Progress */}
                <div className="space-y-3 pt-4 border-t border-border/50">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-primary" />
                      ฐานภาษีสูงสุดของคุณ
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-primary/10 text-primary font-bold text-xs">
                      {taxResult.marginalTaxRate}%
                    </span>
                  </div>
                  <Progress value={bracketProgress} className="h-2.5 bg-secondary" />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{formatCurrency(currentBracket?.min || 0)}</span>
                    <span>{nextBracket ? formatCurrency(currentBracket?.max || 0) : 'MAX'}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

          </div>
        </div>

      </div>

      {/* Yearly Income Tracker */}
      {yearlyHistory.length > 0 && (
        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              ติดตามรายได้รายปี
            </CardTitle>
            <CardDescription className="text-xs">
              แนวโน้มรายได้รวมแต่ละปีจากแผนภาษี (แตะที่ปีเพื่อสลับแผนภาษี)
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-4">
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={yearlyHistory.map((r) => ({
                    yearLabel: `ปี ${r.year + 543}`,
                    รายได้ทั้งปี: r.estimatedIncome > 0 ? r.estimatedIncome : r.actualIncome,
                  }))}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
                  <XAxis dataKey="yearLabel" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) =>
                      v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1000)}k`
                    }
                  />
                  <RechartsTooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    formatter={(value: any, name: any) => [formatCurrency(Number(value) || 0), name]}
                    contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                  />
                  <Bar dataKey="รายได้ทั้งปี" fill="#10b981" radius={[8, 8, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2">
              {[...yearlyHistory].reverse().map((row) => {
                const isSelected = String(row.year) === selectedYear
                const isExpanded = expandedYear === row.year
                const hasBreakdown =
                  (row.salaryQ1 ?? 0) > 0 || (row.salaryMid ?? 0) > 0 || (row.salaryQ4 ?? 0) > 0
                const avgMonthly = row.estimatedIncome > 0 ? Math.round((row.estimatedIncome / 12) * 100) / 100 : 0
                const monthlyActual = row.monthlyActual || Array(12).fill(0)

                const monthsData = THAI_MONTHS.map((label, m) => {
                  const actual = Number(monthlyActual[m] || 0)
                  if (actual > 0) {
                    return { label, amount: actual, isActual: true }
                  }
                  const planned = hasBreakdown
                    ? m <= 2
                      ? row.salaryQ1 || 0
                      : m <= 8
                      ? row.salaryMid || 0
                      : row.salaryQ4 || 0
                    : avgMonthly
                  return { label, amount: Math.round(planned * 100) / 100, isActual: false }
                })

                const extra = row.extraIncome || 0
                const monthSum =
                  Math.round((monthsData.reduce((s, d) => s + d.amount, 0) + extra) * 100) / 100

                return (
                  <div
                    key={row.year}
                    className={`overflow-hidden rounded-xl border transition ${
                      isSelected
                        ? "border-emerald-500/50 bg-emerald-500/[0.06]"
                        : "border-border/50 bg-background/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedYear((prev) => (prev === row.year ? null : row.year))}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-foreground">
                          ปี {row.year + 543}
                          {row.growthPct !== null && (
                            <span
                              className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                row.growthPct >= 0
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {row.growthPct >= 0 ? "+" : ""}
                              {row.growthPct}%
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          กบข. {formatCurrency(row.gpf)}
                          {row.actualIncome > 0 ? ` · ติ๊กรับจริง ${formatCurrency(row.actualIncome)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <p className="font-bold tabular-nums text-foreground">
                            {formatCurrency(row.estimatedIncome > 0 ? row.estimatedIncome : row.actualIncome)}
                          </p>
                          <p className="text-[10px] text-muted-foreground">รายได้/ปี</p>
                        </div>
                        <ChevronDown
                          className={`h-4 w-4 text-muted-foreground transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="space-y-2.5 border-t border-border/50 bg-background/75 p-3">
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {monthsData.map((md) => (
                            <div
                              key={md.label}
                              className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                md.isActual
                                  ? "border-blue-500/30 bg-blue-500/5"
                                  : "border-border/40 bg-muted/30"
                              }`}
                            >
                              <span className="flex items-center gap-1 font-medium text-muted-foreground">
                                {md.label}
                                {md.isActual && (
                                  <span className="rounded bg-blue-500/15 px-1 py-0.2 text-[9px] font-semibold text-blue-600 dark:text-blue-400">
                                    จริง
                                  </span>
                                )}
                              </span>
                              <span className="font-semibold tabular-nums text-foreground">
                                ฿{md.amount.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>

                        {extra > 0 && (
                          <div className="flex items-center justify-between rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-1.5 text-[11px]">
                            <span className="font-medium text-amber-700 dark:text-amber-300">
                              รายได้อื่น / ตกเบิกทั้งปี
                            </span>
                            <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                              +฿{extra.toLocaleString()}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
                          <div className="text-xs">
                            <span className="text-muted-foreground">รวมทั้งปี </span>
                            <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(monthSum)}
                            </strong>
                          </div>
                          {!isSelected && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => setSelectedYear(String(row.year))}
                            >
                              เปิดแผนภาษีปีนี้
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Smart Advice Card (bottom) */}
      <Card className="border border-blue-500/20 bg-blue-500/5 shadow-sm">
        <CardContent className="p-4 flex gap-3">
          <div className="shrink-0 mt-0.5">
            <Info className="w-5 h-5 text-blue-500" />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold text-blue-700 dark:text-blue-400">คำแนะนำอัจฉริยะ</h4>
            <p className="text-xs sm:text-sm text-blue-600/80 dark:text-blue-300/80 leading-relaxed">
              ฐานภาษีปัจจุบันของคุณคือ <strong className="text-blue-700 dark:text-blue-300">{taxResult.marginalTaxRate}%</strong>
              {' '}หมายความว่าทุกๆ 1,000 บาทที่คุณนำไปซื้อ RMF/Thai ESG หรือประกัน คุณจะได้เงินคืนถึง <strong>{taxResult.marginalTaxRate * 10} บาท</strong>
              {bracketProgress > 80 && (
                <span className="block mt-1.5 font-medium text-orange-600 dark:text-orange-400">
                  ⚠️ เงินได้สุทธิของคุณใกล้ทะลุฐานภาษีถัดไปแล้ว ลองพิจารณาเพิ่มค่าลดหย่อนเพื่อรักษาฐานภาษีนี้ไว้!
                </span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
