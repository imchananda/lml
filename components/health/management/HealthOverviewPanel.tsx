"use client"

import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Droplets,
  Moon,
  Pill,
  ListChecks,
  AlertTriangle,
  Calendar,
  Activity,
  Sparkles,
  Loader2,
  Info,
  Scale,
  Flame,
  Dumbbell,
  ChevronRight,
} from "lucide-react"
import { cn } from "@/lib/utils"

type OverviewProps = {
  mgmt: any
  bodySummary: any
  onSetupStarter: () => void
  settingUp: boolean
  onJumpTab: (tab: string) => void
}

export function HealthOverviewPanel({
  mgmt,
  bodySummary,
  onSetupStarter,
  settingUp,
  onJumpTab,
}: OverviewProps) {
  if (!mgmt) return null

  const ov = mgmt.overview || {}
  const alerts: any[] = mgmt.alerts || []

  const waterPct = ov.waterGoalMl > 0 ? Math.min(100, Math.round((ov.waterMl / ov.waterGoalMl) * 100)) : 0
  const checklistPct =
    ov.checklistTotal > 0 ? Math.round((ov.checklistDone / ov.checklistTotal) * 100) : 0
  const sleepHours = ov.sleepMinutes ? (ov.sleepMinutes / 60).toFixed(1) : null
  const latestSleepHours = ov.latestSleepMinutes ? (ov.latestSleepMinutes / 60).toFixed(1) : null

  const weightCurrent = bodySummary?.hasWeightData ? bodySummary?.weight?.current : null
  const bmiScore = bodySummary?.hasWeightData && bodySummary?.hasProfileData ? bodySummary?.bmi?.score : null
  const bmiCategory = bodySummary?.bmi?.category ? String(bodySummary.bmi.category).split(" (")[0] : null
  const calConsumed = bodySummary?.calories?.consumed || 0
  const calTarget = bodySummary?.calories?.target || 2000
  const weeklyWorkouts = bodySummary?.workouts?.weeklyCount || 0
  const weeklyMinutes = bodySummary?.workouts?.weeklyDuration || 0

  return (
    <div className="space-y-4">
      {/* 1. First-time starter setup banner (private user-triggered) */}
      {!mgmt.hasSetup && (
        <Card className="border-amber-500/30 bg-amber-500/5 shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <Sparkles className="h-4 w-4 text-amber-500" />
                เริ่มต้นใช้งาน Personal Health Management
              </p>
              <p className="text-xs text-muted-foreground">
                กดสร้างรายการตั้งต้น (ตารางชีวิต 05:15–22:00, Checklist 11 ข้อ, แผนยา 3 รายการ, ประเภทอาการ 3 หมวด และกฎแจ้งเตือน) — ข้อมูลทุกอย่างแก้ไขได้เองภายหลัง
              </p>
            </div>
            <Button
              size="sm"
              disabled={settingUp}
              onClick={onSetupStarter}
              className="min-h-[40px] shrink-0 bg-amber-600 text-white hover:bg-amber-700"
            >
              {settingUp ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 h-4 w-4" />
              )}
              สร้างรายการตั้งต้น
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 2. Alerts / Red-Flag Banner (highest priority when active) */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div
              key={a.key}
              className={cn(
                "flex items-start gap-2.5 rounded-2xl border p-3 text-xs",
                a.severity === "emergency" &&
                  "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                a.severity === "warning" &&
                  "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                a.severity === "info" && "border-border/60 bg-card/85 text-foreground"
              )}
            >
              {a.severity === "info" ? (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
              ) : (
                <AlertTriangle
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    a.severity === "emergency" ? "text-rose-500" : "text-amber-500"
                  )}
                />
              )}
              <div className="space-y-0.5">
                <p className="font-bold">{a.title}</p>
                <p className="opacity-85">{a.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. 4 Daily KPI Cards (2x2 mobile -> 4 cols desktop) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onJumpTab("daily")}
          className="rounded-2xl border border-border/60 bg-card/90 p-3.5 text-left shadow-sm transition hover:border-sky-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">น้ำดื่มวันนี้</span>
            <Droplets className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-foreground sm:text-xl">
            {(ov.waterMl || 0).toLocaleString()}{" "}
            <span className="text-xs font-normal text-muted-foreground">ml</span>
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${waterPct}%` }} />
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            เป้า {(ov.waterGoalMl || 2000).toLocaleString()} ml ({waterPct}%)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpTab("daily")}
          className="rounded-2xl border border-border/60 bg-card/90 p-3.5 text-left shadow-sm transition hover:border-indigo-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">การนอนวันนี้</span>
            <Moon className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-foreground sm:text-xl">
            {sleepHours ? `${sleepHours} ชม.` : latestSleepHours ? `${latestSleepHours} ชม.` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {sleepHours ? "บันทึกวันนี้แล้ว" : latestSleepHours ? "ครั้งล่าสุด" : "ยังไม่มีบันทึก"} · เป้า 7–8 ชม.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpTab("symptoms")}
          className="rounded-2xl border border-border/60 bg-card/90 p-3.5 text-left shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">ขับถ่ายล่าสุด</span>
            <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-foreground sm:text-xl">
            {ov.daysSinceLastBm === null
              ? "—"
              : ov.daysSinceLastBm === 0
              ? "วันนี้"
              : `${ov.daysSinceLastBm} วันก่อน`}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {ov.lastBmDateKey || "ยังไม่มีบันทึกขับถ่าย"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpTab("medication")}
          className="rounded-2xl border border-border/60 bg-card/90 p-3.5 text-left shadow-sm transition hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">การกินยาวันนี้</span>
            <Pill className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-foreground sm:text-xl">
            {ov.scheduledMedsTaken || 0} / {ov.scheduledMedsTotal || 0}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">ยาประจำที่บันทึกแล้ว</p>
        </button>
      </div>

      {/* 4. Compact 1-Row 3-Column "ร่างกายวันนี้" Summary Card */}
      <Card className="border-amber-500/20 bg-card/90 shadow-sm">
        <CardContent className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-bold text-foreground sm:text-sm">ร่างกายวันนี้</p>
            <Link
              href="/health/log"
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
            >
              บันทึกร่างกาย <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* Weight / BMI */}
            <Link
              href="/health/log"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-amber-500/40"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Scale className="h-3.5 w-3.5 text-amber-500" /> น้ำหนักล่าสุด / BMI
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-foreground sm:text-lg">
                  {weightCurrent !== null ? `${weightCurrent} กก.` : "ยังไม่มีข้อมูล"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {bmiScore !== null ? `BMI ${bmiScore.toFixed(1)} · ${bmiCategory}` : "ตั้งส่วนสูงและน้ำหนักเพื่อคำนวณ"}
                </p>
              </div>
            </Link>

            {/* Calories Today */}
            <Link
              href="/health/calories"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-orange-500/40"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Flame className="h-3.5 w-3.5 text-orange-500" /> แคลอรีวันนี้
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-foreground sm:text-lg">
                  {calConsumed.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    / {calTarget.toLocaleString()} kcal
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {calConsumed <= calTarget
                    ? `เหลืออีก ${(calTarget - calConsumed).toLocaleString()} kcal`
                    : `เกินเป้า ${(calConsumed - calTarget).toLocaleString()} kcal`}
                </p>
              </div>
            </Link>

            {/* Weekly Workouts */}
            <Link
              href="/health/calories?tab=workouts"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-muted/40 p-3 transition hover:border-emerald-500/40"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <Dumbbell className="h-3.5 w-3.5 text-emerald-500" /> ออกกำลังกายสัปดาห์นี้
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-foreground sm:text-lg">
                  {weeklyWorkouts} ครั้ง
                </p>
                <p className="text-[11px] text-muted-foreground">
                  รวม {weeklyMinutes} นาที (7 วันล่าสุด)
                </p>
              </div>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 5. Checklist Progress & Next Appointment */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onJumpTab("daily")}
          className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 text-left shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
              <ListChecks className="h-4 w-4 text-amber-500" />
              Daily Checklist วันนี้
            </span>
            <span className="text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {checklistPct}%
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {ov.checklistDone || 0} / {ov.checklistTotal || 0} ข้อ
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${checklistPct}%` }} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJumpTab("checkup")}
          className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/90 p-4 text-left shadow-sm transition hover:border-sky-500/40"
        >
          <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Calendar className="h-4 w-4 text-sky-500" />
            นัดหมายแพทย์ครั้งถัดไป
          </p>
          {ov.nextAppointment ? (
            <div className="mt-2 space-y-0.5">
              <p className="truncate text-sm font-bold text-foreground">{ov.nextAppointment.title}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(ov.nextAppointment.appointmentAt).toLocaleDateString("th-TH", {
                  timeZone: "Asia/Bangkok",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
                {ov.nextAppointment.facility ? ` · ${ov.nextAppointment.facility}` : ""}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">ยังไม่มีนัดหมายแพทย์ที่กำลังจะถึง</p>
          )}
        </button>
      </div>

      {/* 6. Medical disclaimer */}
      <p className="rounded-xl border border-border/50 bg-muted/30 px-3.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
        หมายเหตุ: {mgmt.disclaimer}
      </p>
    </div>
  )
}
