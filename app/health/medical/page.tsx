"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import { Stethoscope, Loader2, FileText, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { HealthSymptomsTab } from "@/components/health/management/HealthSymptomsTab"
import { HealthMedicationTab } from "@/components/health/management/HealthMedicationTab"
import { HealthCheckupTab } from "@/components/health/management/HealthCheckupTab"
import { HealthCalendarPanel } from "@/components/health/management/HealthCalendarPanel"
import { HealthAnalyticsTab } from "@/components/health/management/HealthAnalyticsTab"

const MEDICAL_TABS = [
  { id: "symptoms", label: "อาการ" },
  { id: "medication", label: "ยา" },
  { id: "checkup", label: "ตรวจ" },
  { id: "analytics", label: "วิเคราะห์" },
] as const

type MedicalTabId = (typeof MEDICAL_TABS)[number]["id"]

function isMedicalTab(v: string | null): v is MedicalTabId {
  return v === "symptoms" || v === "medication" || v === "checkup" || v === "analytics"
}

function MedicalPageInner() {
  const searchParams = useSearchParams()
  const initialTab = searchParams.get("tab")
  const [activeTab, setActiveTab] = useState<MedicalTabId>(
    isMedicalTab(initialTab) ? initialTab : "symptoms"
  )
  const [mgmt, setMgmt] = useState<any>(null)
  const [bodySummary, setBodySummary] = useState<any>(null)
  const [mgmtDays, setMgmtDays] = useState<number>(30)
  const [showDoctorCard, setShowDoctorCard] = useState(false)

  useEffect(() => {
    const t = searchParams.get("tab")
    if (isMedicalTab(t)) setActiveTab(t)
  }, [searchParams])

  const fetchMgmt = useCallback(
    async (days = mgmtDays) => {
      try {
        const [mgmtRes, sumRes] = await Promise.all([
          fetch(`/api/health/management/summary?days=${days}`, { cache: "no-store" }),
          fetch("/api/health/summary", { cache: "no-store" }),
        ])
        if (mgmtRes.ok) setMgmt(await mgmtRes.json())
        if (sumRes.ok) setBodySummary(await sumRes.json())
      } catch {}
    },
    [mgmtDays]
  )

  useEffect(() => {
    fetchMgmt(mgmtDays)
  }, [fetchMgmt, mgmtDays])

  const ov = mgmt?.overview || {}
  const activeMeds: any[] = mgmt?.medications || mgmt?.activeMedications || []
  const nextAppt = mgmt?.nextAppointment || ov?.nextAppointment || null
  const todayLabel = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "long",
  }).format(new Date())

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header (1 row on mobile) */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <Stethoscope className="h-5 w-5 shrink-0 text-rose-500 sm:h-6 sm:w-6" />
            <span className="truncate">การรักษา</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            ติดตามอาการ ยาและอาหารเสริม ประวัติตรวจสุขภาพ และแนวโน้มระยะยาว
          </p>
        </div>

        <Button
          variant={showDoctorCard ? "default" : "outline"}
          size="sm"
          onClick={() => setShowDoctorCard((v) => !v)}
          className={cn(
            "h-9 shrink-0 px-3 text-xs font-semibold",
            showDoctorCard && "bg-rose-600 text-white hover:bg-rose-700"
          )}
        >
          {showDoctorCard ? <X className="mr-1 h-4 w-4" /> : <FileText className="mr-1 h-4 w-4 text-rose-500" />}
          <span>สรุปพบแพทย์</span>
        </Button>
      </div>

      {/* 1-Page Doctor Visit Summary Card */}
      {showDoctorCard && (
        <Card className="border-rose-500/30 bg-card shadow-md">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2 pt-4 px-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <FileText className="h-4 w-4 text-rose-500" />
                สรุปข้อมูลสุขภาพสำหรับพบแพทย์
              </CardTitle>
              <CardDescription className="text-xs">
                ข้อมูล ณ วันที่ {todayLabel} (ย้อนหลัง {mgmtDays} วัน)
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-8 shrink-0 text-xs print:hidden"
            >
              <Printer className="mr-1 h-3.5 w-3.5" /> พิมพ์
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-2 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-border/60 bg-muted/40 p-2.5">
                <p className="text-[10px] text-muted-foreground">น้ำหนัก / BMI</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {bodySummary?.hasWeightData ? `${bodySummary.weight.current} กก.` : "—"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {bodySummary?.hasProfileData && bodySummary?.bmi?.score
                    ? `BMI ${bodySummary.bmi.score.toFixed(1)}`
                    : "ยังไม่มีข้อมูล"}
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/40 p-2.5">
                <p className="text-[10px] text-muted-foreground">ขับถ่ายล่าสุด</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {ov.daysSinceLastBm === null || ov.daysSinceLastBm === undefined
                    ? "—"
                    : ov.daysSinceLastBm === 0
                    ? "วันนี้"
                    : `${ov.daysSinceLastBm} วันก่อน`}
                </p>
                <p className="text-[10px] text-muted-foreground">{ov.lastBmDateKey || "ไม่มีบันทึก"}</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/40 p-2.5">
                <p className="text-[10px] text-muted-foreground">น้ำดื่มวันนี้</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {(ov.waterMl || 0).toLocaleString()} ml
                </p>
                <p className="text-[10px] text-muted-foreground">เป้า {(ov.waterGoalMl || 2000).toLocaleString()} ml</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/40 p-2.5">
                <p className="text-[10px] text-muted-foreground">ยาประจำวันนี้</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {ov.scheduledMedsTaken || 0} / {ov.scheduledMedsTotal || 0}
                </p>
                <p className="text-[10px] text-muted-foreground">มื้อที่บันทึกแล้ว</p>
              </div>
            </div>

            {activeMeds.length > 0 && (
              <div className="rounded-xl border border-border/60 bg-background/70 p-3 space-y-1">
                <p className="font-bold text-foreground">รายการยา / อาหารเสริมปัจจุบัน</p>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  {activeMeds.map((m: any) => (
                    <li key={m.id}>
                      <strong className="text-foreground">{m.name}</strong> {m.dosage} {m.unit}
                      {m.instructions ? ` — ${m.instructions}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {nextAppt && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-sky-800 dark:text-sky-300">
                <strong>นัดแพทย์ครั้งถัดไป:</strong> {nextAppt.title || nextAppt.doctorName || "นัดหมายแพทย์"}
                {nextAppt.appointmentAt
                  ? ` · ${new Date(nextAppt.appointmentAt).toLocaleDateString("th-TH")}`
                  : ""}
              </div>
            )}

            <p className="text-[10px] text-muted-foreground">
              * เอกสารสรุปนี้ใช้เพื่อประกอบการแจ้งข้อมูลแก่แพทย์เท่านั้น ไม่ใช่ข้อวินิจฉัยทางการแพทย์
            </p>
          </CardContent>
        </Card>
      )}

      {/* Clean 4-Tab Bar */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border/60 bg-card/85 p-1 shadow-sm print:hidden">
        {MEDICAL_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={cn(
              "whitespace-nowrap rounded-xl px-2 py-2 text-center text-xs font-semibold transition sm:text-sm",
              activeTab === t.id
                ? "bg-amber-600 text-white shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="print:hidden">
        {activeTab === "symptoms" && (
          <HealthSymptomsTab onChanged={() => fetchMgmt(mgmtDays)} />
        )}

        {activeTab === "medication" && (
          <HealthMedicationTab onChanged={() => fetchMgmt(mgmtDays)} />
        )}

        {activeTab === "checkup" && (
          <HealthCheckupTab onChanged={() => fetchMgmt(mgmtDays)} />
        )}

        {activeTab === "analytics" && (
          <div className="space-y-4">
            <HealthCalendarPanel />
            <HealthAnalyticsTab
              mgmt={mgmt}
              days={mgmtDays}
              onChangeDays={(d) => {
                setMgmtDays(d)
                fetchMgmt(d)
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default function MedicalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        </div>
      }
    >
      <MedicalPageInner />
    </Suspense>
  )
}
