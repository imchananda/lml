"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { WeightChart } from "@/components/health/WeightChart"
import { MeasurementRadar } from "@/components/health/MeasurementRadar"
import { Loader2, TrendingUp, Activity, Ruler, BarChart2 } from "lucide-react"
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Bar } from "recharts"

export function HealthProgressPanel() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const fetchSummary = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/summary", { cache: "no-store" })
      if (res.ok) {
        setData(await res.json())
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    )
  }

  const weightHistory = data?.weight?.history || []
  const calorieHistory = data?.calories?.history || []
  const measurements = data?.measurements || null

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Weight history */}
      <Card className="glass-card border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-amber-500" />
            ความเปลี่ยนแปลงของน้ำหนักตัว
          </CardTitle>
          <CardDescription className="text-xs">เปรียบเทียบน้ำหนักจริงกับเป้าหมาย</CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {weightHistory.length > 0 ? (
            <WeightChart data={weightHistory} goalWeight={data?.goal?.target} />
          ) : (
            <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground text-sm text-center">
              ยังไม่มีข้อมูลน้ำหนักตัว กดแท็บน้ำหนักเพื่อเริ่มบันทึก
            </div>
          )}
        </CardContent>
      </Card>

      {/* Body Measurements Radar */}
      <Card className="glass-card border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Ruler className="h-4 w-4 text-amber-500" />
            สัดส่วนร่างกายล่าสุด
          </CardTitle>
          <CardDescription className="text-xs">โครงสร้างร่างกายปัจจุบันแบบ Radar Chart</CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {measurements ? (
            <MeasurementRadar measurements={measurements} />
          ) : (
            <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground text-sm text-center">
              ยังไม่มีข้อมูลสัดส่วน กดแท็บสัดส่วนเพื่อเริ่มบันทึก
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calorie history */}
      <Card className="glass-card border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Activity className="h-4 w-4 text-amber-500" />
            ประวัติแคลอรีสะสม 7 วัน
          </CardTitle>
          <CardDescription className="text-xs">เปรียบเทียบแคลอรีที่บริโภคจริงกับเป้าหมายรายวัน</CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {calorieHistory.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calorieHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid rgba(255,255,255,0.1)",
                      background: "rgba(15,15,20,0.9)",
                      color: "#fff",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar name="บริโภคจริง (kcal)" dataKey="calories" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar name="เป้าหมาย (kcal)" dataKey="target" fill="#6b7280" opacity={0.5} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground text-sm text-center">
              ยังไม่มีข้อมูลบันทึกแคลอรีในช่วง 7 วันที่ผ่านมา
            </div>
          )}
        </CardContent>
      </Card>

      {/* Body Index Analysis */}
      <Card className="glass-card border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-amber-500" />
            วิเคราะห์ดัชนีร่างกายปัจจุบัน
          </CardTitle>
          <CardDescription className="text-xs">สรุปจากข้อมูลสรีระล่าสุดของคุณ</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60">
            <span className="text-xs text-muted-foreground block">ค่าดัชนีมวลกาย (BMI)</span>
            <p className="text-lg font-black text-amber-500 mt-0.5">
              {data?.bmi?.score?.toFixed(1) || "—"} ({data?.bmi?.category || "ไม่มีข้อมูล"})
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              ระดับกิจกรรม:{" "}
              <span className="font-semibold text-foreground">
                {data?.activityLevel === "SEDENTARY"
                  ? "ไม่ค่อยขยับร่างกาย"
                  : data?.activityLevel === "LIGHT"
                  ? "กิจกรรมระดับเบา"
                  : data?.activityLevel === "MODERATE"
                  ? "กิจกรรมปานกลาง"
                  : "กระฉับกระเฉงมาก"}
              </span>
            </p>
          </div>

          {measurements && (
            <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60">
              <span className="text-xs text-muted-foreground block">อัตราส่วนรอบเอวต่อสะโพก (WHR)</span>
              <p className="text-lg font-black text-amber-500 mt-0.5">
                {measurements.ratio?.toFixed(2) || "—"} (ความเสี่ยง {measurements.risk})
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ช่วยสะท้อนสมดุลไขมันช่วงเอวเทียบกับสะโพก
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
