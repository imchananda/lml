"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { BodyMetricForm } from "@/components/health/BodyMetricForm"
import { MeasurementForm } from "@/components/health/MeasurementForm"
import { HealthGoalsPanel } from "@/components/health/HealthGoalsPanel"
import { HealthProgressPanel } from "@/components/health/HealthProgressPanel"
import { Plus, Trash2, Edit2, Loader2, Scale, Ruler, Calendar as CalendarIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const BODY_TABS = [
  { id: "metrics", label: "น้ำหนัก" },
  { id: "measurements", label: "สัดส่วน" },
  { id: "goals", label: "เป้าหมาย" },
  { id: "charts", label: "กราฟ" },
] as const

type BodyTabId = (typeof BODY_TABS)[number]["id"]

function isBodyTab(v: string | null): v is BodyTabId {
  return v === "metrics" || v === "measurements" || v === "goals" || v === "charts"
}

function HealthLogInner() {
  const searchParams = useSearchParams()
  const initialTab = searchParams.get("tab")
  const [activeTab, setActiveTab] = useState<BodyTabId>(
    isBodyTab(initialTab) ? initialTab : "metrics"
  )

  useEffect(() => {
    const t = searchParams.get("tab")
    if (isBodyTab(t)) setActiveTab(t)
  }, [searchParams])

  const [metrics, setMetrics] = useState<any[]>([])
  const [measurements, setMeasurements] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [openMetricForm, setOpenMetricForm] = useState(false)
  const [openMeasurementForm, setOpenMeasurementForm] = useState(false)
  const [editMetric, setEditMetric] = useState<any | null>(null)
  const [editMeasurement, setEditMeasurement] = useState<any | null>(null)

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch("/api/health/metrics", { cache: "no-store" })
      if (res.ok) setMetrics(await res.json())
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchMeasurements = useCallback(async () => {
    try {
      const res = await fetch("/api/health/measurements", { cache: "no-store" })
      if (res.ok) setMeasurements(await res.json())
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    await Promise.all([fetchMetrics(), fetchMeasurements()])
    setLoading(false)
  }, [fetchMetrics, fetchMeasurements])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleDeleteMetric = async (id: string) => {
    if (!confirm("ต้องการลบข้อมูลน้ำหนักตัวรายการนี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/health/metrics?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบข้อมูลเรียบร้อยแล้ว!")
      fetchMetrics()
    } catch {
      toast.error("ลบข้อมูลไม่สำเร็จ")
    }
  }

  const handleDeleteMeasurement = async (id: string) => {
    if (!confirm("ต้องการลบข้อมูลสัดส่วนรายการนี้ใช่หรือไม่?")) return
    try {
      const res = await fetch(`/api/health/measurements?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("ลบข้อมูลสัดส่วนเรียบร้อยแล้ว!")
      fetchMeasurements()
    } catch {
      toast.error("ลบข้อมูลไม่สำเร็จ")
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header (1 row on mobile) */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <Scale className="h-5 w-5 shrink-0 text-amber-500 sm:h-6 sm:w-6" />
            <span className="truncate">ร่างกาย</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            น้ำหนัก สัดส่วน เป้าหมาย และกราฟวิเคราะห์ความคืบหน้า
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {activeTab === "metrics" && (
            <Button
              size="sm"
              onClick={() => {
                setEditMetric(null)
                setOpenMetricForm(true)
              }}
              className="h-9 bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 sm:text-sm"
            >
              <Plus className="mr-1 h-4 w-4" />
              <span className="sm:hidden">บันทึก</span>
              <span className="hidden sm:inline">บันทึกน้ำหนัก</span>
            </Button>
          )}
          {activeTab === "measurements" && (
            <Button
              size="sm"
              onClick={() => {
                setEditMeasurement(null)
                setOpenMeasurementForm(true)
              }}
              className="h-9 bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 sm:text-sm"
            >
              <Plus className="mr-1 h-4 w-4" />
              <span className="sm:hidden">บันทึก</span>
              <span className="hidden sm:inline">วัดสัดส่วนร่างกาย</span>
            </Button>
          )}
        </div>
      </div>

      {/* Clean 4-Tab Bar */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border/60 bg-card/85 p-1 shadow-sm">
        {BODY_TABS.map((t) => (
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

      {activeTab === "goals" ? (
        <HealthGoalsPanel />
      ) : activeTab === "charts" ? (
        <HealthProgressPanel />
      ) : loading ? (
        <div className="flex items-center justify-center h-[30vh]">
          <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        </div>
      ) : activeTab === "metrics" ? (
        <Card className="glass-card shadow-sm border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-500" />
              ประวัติน้ำหนักตัว
            </CardTitle>
            <CardDescription className="text-xs">รายการบันทึกน้ำหนัก ไขมัน และมวลกล้ามเนื้อย้อนหลัง</CardDescription>
          </CardHeader>
          <CardContent className="p-0 sm:p-6 sm:pt-0">
            {metrics.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                ยังไม่มีข้อมูลบันทึกน้ำหนักตัว กดปุ่ม &quot;บันทึกน้ำหนัก&quot; เพื่อเริ่มบันทึกครั้งแรก
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-border/60">
                      <TableHead>วันที่</TableHead>
                      <TableHead className="text-right">น้ำหนัก (kg)</TableHead>
                      <TableHead className="text-right">ไขมัน (%)</TableHead>
                      <TableHead className="text-right">กล้ามเนื้อ (kg)</TableHead>
                      <TableHead>หมายเหตุ</TableHead>
                      <TableHead className="w-[84px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metrics.map((item) => (
                      <TableRow key={item.id} className="hover:bg-muted/30 border-border/50">
                        <TableCell className="font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs">
                            <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                            {new Date(item.date).toLocaleDateString("th-TH", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm font-extrabold text-amber-500 tabular-nums">
                          {item.weightKg.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {item.bodyFatPct !== null ? `${item.bodyFatPct.toFixed(2)} %` : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {item.muscleMassKg !== null ? `${item.muscleMassKg.toFixed(2)} กก.` : "—"}
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate text-muted-foreground text-xs">
                          {item.note || "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                              onClick={() => {
                                setEditMetric(item)
                                setOpenMetricForm(true)
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-red-500"
                              onClick={() => handleDeleteMetric(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="glass-card shadow-sm border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Ruler className="h-4 w-4 text-amber-500" />
              ประวัติสัดส่วนร่างกาย
            </CardTitle>
            <CardDescription className="text-xs">รายการสัดส่วนขนาดรอบตัวย้อนหลัง (ซม.)</CardDescription>
          </CardHeader>
          <CardContent className="p-0 sm:p-6 sm:pt-0">
            {measurements.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                ยังไม่มีข้อมูลการวัดสัดส่วนตัว กดปุ่ม &quot;วัดสัดส่วนร่างกาย&quot; เพื่อบันทึกครั้งแรก
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-border/60">
                      <TableHead>วันที่</TableHead>
                      <TableHead className="text-right">อก</TableHead>
                      <TableHead className="text-right">เอว</TableHead>
                      <TableHead className="text-right">สะโพก</TableHead>
                      <TableHead className="text-right">ก้น</TableHead>
                      <TableHead className="text-right">ต้นแขน (ซ/ข)</TableHead>
                      <TableHead className="text-right">ต้นขา (ซ/ข)</TableHead>
                      <TableHead className="text-right">น่อง (ซ/ข)</TableHead>
                      <TableHead className="w-[84px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {measurements.map((item) => (
                      <TableRow key={item.id} className="hover:bg-muted/30 border-border/50">
                        <TableCell className="font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-xs">
                            <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                            {new Date(item.date).toLocaleDateString("th-TH", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {item.chestCm ? `${Number(item.chestCm).toFixed(2)}` : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-extrabold text-amber-500 tabular-nums">
                          {item.waistCm ? `${Number(item.waistCm).toFixed(2)}` : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {item.hipCm ? `${Number(item.hipCm).toFixed(2)}` : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {item.buttCm ? `${Number(item.buttCm).toFixed(2)}` : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {item.leftArmCm != null ? Number(item.leftArmCm).toFixed(1) : "—"} / {item.rightArmCm != null ? Number(item.rightArmCm).toFixed(1) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {item.leftThighCm != null ? Number(item.leftThighCm).toFixed(1) : "—"} / {item.rightThighCm != null ? Number(item.rightThighCm).toFixed(1) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {item.leftCalfCm != null ? Number(item.leftCalfCm).toFixed(1) : "—"} / {item.rightCalfCm != null ? Number(item.rightCalfCm).toFixed(1) : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                              onClick={() => {
                                setEditMeasurement(item)
                                setOpenMeasurementForm(true)
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-red-500"
                              onClick={() => handleDeleteMeasurement(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dialogs */}
      <Dialog open={openMetricForm} onOpenChange={setOpenMetricForm}>
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle>{editMetric ? "แก้ไขข้อมูลน้ำหนักตัว" : "บันทึกน้ำหนักตัววันนี้"}</DialogTitle>
            <DialogDescription>บันทึกองค์ประกอบของร่างกายและระดับน้ำหนักตัวของคุณ</DialogDescription>
          </DialogHeader>
          <BodyMetricForm
            initialData={editMetric}
            onSuccess={() => {
              setOpenMetricForm(false)
              setEditMetric(null)
              fetchMetrics()
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={openMeasurementForm} onOpenChange={setOpenMeasurementForm}>
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60 max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editMeasurement ? "แก้ไขสัดส่วนร่างกาย" : "บันทึกการวัดสัดส่วนรอบตัว"}</DialogTitle>
            <DialogDescription>บันทึกข้อมูลรอบตัวของคุณในหน่วยเซนติเมตร</DialogDescription>
          </DialogHeader>
          <MeasurementForm
            initialData={editMeasurement}
            onSuccess={() => {
              setOpenMeasurementForm(false)
              setEditMeasurement(null)
              fetchMeasurements()
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function HealthLogPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        </div>
      }
    >
      <HealthLogInner />
    </Suspense>
  )
}
