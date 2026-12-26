"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart3, Droplets, Moon, Activity, ListChecks } from "lucide-react"
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts"
import { cn } from "@/lib/utils"

export function HealthAnalyticsTab({
  mgmt,
  days,
  onChangeDays,
}: {
  mgmt: any
  days: number
  onChangeDays: (d: number) => void
}) {
  if (!mgmt) return null
  const an = mgmt.analytics || {}
  const trends: any[] = mgmt.trends || []
  const correlations: any[] = an.correlations || []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
            <BarChart3 className="h-5 w-5 text-amber-500" />
            วิเคราะห์แนวโน้มและความสัมพันธ์ ({days} วันล่าสุด)
          </h3>
          <p className="text-xs text-muted-foreground">
            แสดงความสัมพันธ์จากข้อมูลที่บันทึกไว้จริง ไม่สรุปเป็นเหตุและผลหรือการวินิจฉัยโรค
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[7, 14, 30, 90, 180, 365].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDays(d)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                days === d
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {d} วัน
            </button>
          ))}
        </div>
      </div>

      {/* Observational Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Droplets className="h-3.5 w-3.5 text-sky-500" /> เฉลี่ยน้ำดื่มต่อวัน
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
            {an.waterAvgMl ? `${an.waterAvgMl.toLocaleString()} ml` : "—"}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            วันที่มีการขับถ่าย: {an.waterAvgOnBmDays ? `${an.waterAvgOnBmDays} ml` : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Moon className="h-3.5 w-3.5 text-indigo-500" /> เฉลี่ยเวลานอนต่อวัน
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
            {an.sleepAvgHours ? `${an.sleepAvgHours} ชม.` : "—"}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            ออกกำลังกายสะสม {an.workoutCountInRange || 0} ครั้ง
          </p>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Activity className="h-3.5 w-3.5 text-amber-500" /> ความถี่อาการช่วงนี้
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
            ถ่าย {an.bmCountInRange || 0} ครั้ง
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            เลือดออก {an.hemorrhoidFlareCount || 0} · กรดไหลย้อน {an.gerdCountInRange || 0} · หลัง {an.backPainCountInRange || 0}
          </p>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card/90 p-3.5 shadow-sm">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <ListChecks className="h-3.5 w-3.5 text-emerald-500" /> ความสม่ำเสมอ Checklist
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {an.checklistConsistencyPct || 0}%
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            น้ำหนักล่าสุด {an.latestWeightKg ? `${an.latestWeightKg} กก.` : "—"}
          </p>
        </div>
      </div>

      {/* Sleep & Symptom Severity Chart */}
      <Card className="border-border/60 bg-card/90 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">กราฟการนอน (ชม.) และความรุนแรงอาการสูงสุด (0–10)</CardTitle>
          <CardDescription className="text-xs">เปรียบเทียบแนวโน้มรายวันในช่วง {days} วัน</CardDescription>
        </CardHeader>
        <CardContent className="h-[260px] pl-1">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
            <LineChart data={trends}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
              <RechartsTooltip
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  backgroundColor: "var(--card)",
                  fontSize: "12px",
                }}
              />
              <Line type="monotone" dataKey="sleepHours" stroke="#6366f1" strokeWidth={2} dot={false} name="เวลานอน (ชม.)" />
              <Line type="monotone" dataKey="symptomSeverity" stroke="#f59e0b" strokeWidth={2} dot={false} name="ความรุนแรงอาการ (0–10)" />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Correlation Analysis Cards (with sample size n & Insufficient Data) */}
      {correlations.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {correlations.map((c) => (
            <div key={c.key} className="rounded-2xl border border-border/60 bg-card/90 p-3.5 text-xs shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-foreground">{c.label}</p>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    c.status === "OK"
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {c.status === "OK" ? `n = ${c.sampleCount}` : `ข้อมูลไม่พอ (n = ${c.sampleCount})`}
                </span>
              </div>
              <p className="mt-1 text-muted-foreground">{c.summary}</p>
            </div>
          ))}
        </div>
      )}

      <p className="rounded-xl border border-border/50 bg-muted/30 px-3.5 py-2 text-[11px] text-muted-foreground">
        {mgmt.disclaimer}
      </p>
    </div>
  )
}
