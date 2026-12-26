"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Utensils, Plus, Star, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const GROUPS = ["ทั้งหมด", "7-Eleven", "ร้านอาหารตามสั่ง", "ร้านก๋วยเตี๋ยว", "อาหารทำเอง", "อาหารว่าง"] as const

export function HealthMealPlannerPanel({
  onChanged,
  searchQuery = "",
  selectedMealType,
  onMealTypeChange,
}: {
  onChanged?: () => void
  searchQuery?: string
  selectedMealType?: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK"
  onMealTypeChange?: (meal: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK") => void
}) {
  const [foods, setFoods] = useState<any[]>([])
  const [selectedGroup, setSelectedGroup] = useState<string>("ทั้งหมด")
  const [internalMealType, setInternalMealType] = useState<"BREAKFAST" | "LUNCH" | "DINNER" | "SNACK">("LUNCH")
  const mealType = selectedMealType ?? internalMealType
  const setMealType = (v: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK") => {
    setInternalMealType(v)
    onMealTypeChange?.(v)
  }
  const [loading, setLoading] = useState(true)
  const [loggingId, setLoggingId] = useState<string | null>(null)

  const loadFoods = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/meal-plan", { cache: "no-store" })
      if (res.ok) {
        const d = await res.json()
        setFoods(d.foods || [])
      }
    } catch {
      toast.error("โหลดคลังอาหารไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFoods()
  }, [loadFoods])

  const quickLog = async (food: any) => {
    setLoggingId(food.id)
    const nowTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date())

    try {
      const res = await fetch("/api/health/meal-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "QUICK_LOG",
          mealType: food.mealType || mealType,
          mealTime: nowTime,
          foodName: food.name,
          calories: food.calories,
          proteinG: food.proteinG,
          carbsG: food.carbsG,
          fatG: food.fatG,
          fiberG: food.fiberG,
          sodiumMg: food.sodiumMg,
          isEstimate: food.isEstimate !== false,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(`บันทึก "${food.name}" (${food.calories} kcal) แล้ว`)
      onChanged?.()
    } catch {
      toast.error("บันทึกอาหารไม่สำเร็จ")
    } finally {
      setLoggingId(null)
    }
  }

  const q = searchQuery.trim().toLowerCase()
  const filtered = foods.filter((f) => {
    const matchGroup = selectedGroup === "ทั้งหมด" || f.categoryGroup === selectedGroup
    const matchQuery = !q || String(f.name || "").toLowerCase().includes(q)
    return matchGroup && matchQuery
  })

  return (
    <Card className="border-orange-500/25 bg-card/90 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Utensils className="h-5 w-5 text-orange-500" />
              เมนูแนะนำด่วน (5 หมวด)
            </CardTitle>
            <CardDescription className="text-xs">
              เป้าเริ่มต้น: 1,500–1,700 kcal · โปรตีน 80–100 g · ใยอาหาร 25–30 g
            </CardDescription>
          </div>
          <select
            value={mealType}
            onChange={(e) => setMealType(e.target.value as any)}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="BREAKFAST">มื้อเช้า</option>
            <option value="LUNCH">มื้อกลางวัน</option>
            <option value="DINNER">มื้อเย็น</option>
            <option value="SNACK">ของว่าง</option>
          </select>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                selectedGroup === g ? "bg-orange-500 text-white shadow-sm" : "bg-muted text-muted-foreground"
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 py-8 text-center text-xs text-muted-foreground">
            ยังไม่มีเมนูในหมวดนี้ — กด “สร้างรายการตั้งต้น” ในแท็บภาพรวมเพื่อเพิ่ม 26 เมนูเริ่มต้น
          </p>
        ) : (
          <div className="grid max-h-[380px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filtered.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/85 p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    {f.isFavorite && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />}
                    <p className="truncate font-semibold text-foreground">{f.name}</p>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {f.calories} kcal · P{f.proteinG ?? 0}g · ใย {f.fiberG ?? 0}g
                    {f.isEstimate !== false ? " · ประมาณการ" : " · ฉลากจริง"}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={loggingId === f.id}
                  onClick={() => quickLog(f)}
                  className="h-8 shrink-0 bg-orange-500 px-2.5 text-xs text-white hover:bg-orange-600"
                >
                  {loggingId === f.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Plus className="mr-0.5 h-3.5 w-3.5" /> จด</>}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
