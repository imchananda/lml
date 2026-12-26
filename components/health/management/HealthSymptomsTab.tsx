"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Activity, Plus, Trash2, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { BRISTOL_DESCRIPTIONS, calcMealToBedMinutes } from "@/lib/health-management"
import { cn } from "@/lib/utils"

function bkkToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())
}

export function HealthSymptomsTab({ onChanged }: { onChanged?: () => void }) {
  const [templates, setTemplates] = useState<any[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [activeKey, setActiveKey] = useState<string>("BOWEL_HEMORRHOID")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Shared fields
  const [dateKey, setDateKey] = useState(bkkToday())
  const [severity, setSeverity] = useState("0")
  const [note, setNote] = useState("")

  // Dynamic field values
  const [dataJson, setDataJson] = useState<Record<string, any>>({
    hadBowelMovement: true,
    bristolType: 4,
    stoolSize: "ปกติ",
    hardness: "นิ่มปกติ",
    straining: "ไม่เบ่ง",
    bleeding: "ไม่มี",
    prolapse: "ไม่มี",
  })

  // Custom symptom category creator
  const [newCategoryName, setNewCategoryName] = useState("")
  const [showAllLogs, setShowAllLogs] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/symptoms?days=60")
      if (res.ok) {
        const d = await res.json()
        setTemplates(d.templates || [])
        setLogs(d.logs || [])
      }
    } catch {
      toast.error("โหลดข้อมูลอาการไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const setField = (k: string, v: any) => {
    setDataJson((prev) => ({ ...prev, [k]: v }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const activeTpl = templates.find((t) => t.categoryKey === activeKey)
    try {
      const res = await fetch("/api/health/symptoms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: activeTpl?.id || null,
          categoryKey: activeKey,
          dateKey,
          severity: Number(severity),
          dataJson,
          note: note.trim() || null,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("บันทึกอาการเรียบร้อย")
      setNote("")
      loadData()
      onChanged?.()
    } catch {
      toast.error("บันทึกอาการไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCategoryName.trim()) return
    try {
      const res = await fetch("/api/health/symptoms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TEMPLATE",
          name: newCategoryName.trim(),
        }),
      })
      if (!res.ok) throw new Error()
      const created = await res.json()
      setNewCategoryName("")
      toast.success("เพิ่มประเภทอาการใหม่แล้ว")
      await loadData()
      setActiveKey(created.categoryKey)
    } catch {
      toast.error("เพิ่มประเภทอาการไม่สำเร็จ")
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("ต้องการลบบันทึกอาการนี้ใช่หรือไม่?")) return
    try {
      await fetch(`/api/health/symptoms?id=${id}`, { method: "DELETE" })
      loadData()
      onChanged?.()
    } catch {}
  }

  const mealGap = calcMealToBedMinutes(dataJson.lastMealTime, dataJson.bedTime)

  const categoryButtons =
    templates.length > 0
      ? templates
      : [
          { categoryKey: "BOWEL_HEMORRHOID", name: "ขับถ่าย & ริดสีดวง" },
          { categoryKey: "GERD_THROAT", name: "กรดไหลย้อน & ลำคอ" },
          { categoryKey: "BACK_HIP", name: "ปวดหลัง & สะโพก" },
        ]

  return (
    <div className="space-y-4">
      {/* Category Selector + Add Custom Category */}
      <div className="space-y-2 sm:flex sm:items-center sm:justify-between sm:gap-2 sm:space-y-0">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categoryButtons.map((t) => {
            const shortLabel =
              t.categoryKey === "BOWEL_HEMORRHOID"
                ? "ขับถ่าย"
                : t.categoryKey === "GERD_THROAT"
                ? "กรดไหลย้อน"
                : t.categoryKey === "BACK_HIP"
                ? "หลัง & สะโพก"
                : t.name
            return (
              <button
                key={t.categoryKey}
                type="button"
                onClick={() => {
                  setActiveKey(t.categoryKey)
                  if (t.categoryKey === "BOWEL_HEMORRHOID") {
                    setDataJson({
                      hadBowelMovement: true,
                      bristolType: 4,
                      stoolSize: "ปกติ",
                      hardness: "นิ่มปกติ",
                      straining: "ไม่เบ่ง",
                      bleeding: "ไม่มี",
                      prolapse: "ไม่มี",
                    })
                  } else if (t.categoryKey === "GERD_THROAT") {
                    setDataJson({ lastMealTime: "19:00", bedTime: "22:30" })
                  } else if (t.categoryKey === "BACK_HIP") {
                    setDataJson({ location: "หลังล่าง", sittingMinutes: 60, exerciseResult: "ดีขึ้น" })
                  } else {
                    setDataJson({})
                  }
                }}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition",
                  activeKey === t.categoryKey
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{t.name}</span>
              </button>
            )
          })}
        </div>

        <form onSubmit={handleAddCategory} className="flex w-full gap-1.5 sm:w-auto sm:shrink-0">
          <Input
            placeholder="+ เพิ่มหมวดอาการใหม่"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            className="h-8 flex-1 text-xs sm:w-44"
          />
          <Button type="submit" size="sm" variant="outline" className="h-8 shrink-0 text-xs">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>

      {/* Symptom Log Form */}
      <Card className="border-border/60 bg-card/90 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <Activity className="h-5 w-5 text-amber-500" />
            บันทึกอาการ ({categoryButtons.find((c) => c.categoryKey === activeKey)?.name || activeKey})
          </CardTitle>
          <CardDescription className="text-xs">
            ใช้บันทึกข้อเท็จจริงเพื่อติดตามแนวโน้มและนำไปแจ้งแพทย์ (ไม่ใช่การวินิจฉัยโรค)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">วันที่</Label>
                <Input type="date" value={dateKey} onChange={(e) => setDateKey(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ระดับความรุนแรง/เจ็บ (0–10)</Label>
                <Input
                  type="number"
                  min="0"
                  max="10"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {activeKey === "BOWEL_HEMORRHOID" && (
              <div className="space-y-3 rounded-xl border border-border/50 bg-muted/30 p-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(dataJson.hadBowelMovement)}
                    onChange={(e) => setField("hadBowelMovement", e.target.checked)}
                    className="h-4 w-4 accent-amber-600"
                  />
                  วันนี้มีการขับถ่าย (เอาติ๊กออกเพื่อบันทึกว่า “ไม่ได้ขับถ่าย”)
                </label>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Bristol Scale (1–7)</Label>
                    <select
                      value={dataJson.bristolType || 4}
                      onChange={(e) => setField("bristolType", Number(e.target.value))}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={n}>
                          {BRISTOL_DESCRIPTIONS[n]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">ขนาดอุจจาระ</Label>
                    <select
                      value={dataJson.stoolSize || "ปกติ"}
                      onChange={(e) => setField("stoolSize", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["เล็ก", "ปกติ", "ใหญ่"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">ความแข็ง</Label>
                    <select
                      value={dataJson.hardness || "นิ่มปกติ"}
                      onChange={(e) => setField("hardness", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["เหลว", "นิ่มปกติ", "แข็ง"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">ระดับการเบ่ง</Label>
                    <select
                      value={dataJson.straining || "ไม่เบ่ง"}
                      onChange={(e) => setField("straining", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["ไม่เบ่ง", "เล็กน้อย", "มาก"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">เลือดออก</Label>
                    <select
                      value={dataJson.bleeding || "ไม่มี"}
                      onChange={(e) => setField("bleeding", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["ไม่มี", "ติดกระดาษ", "หยดเล็กน้อย", "ออกมาก"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">ก้อนยื่น</Label>
                    <select
                      value={dataJson.prolapse || "ไม่มี"}
                      onChange={(e) => setField("prolapse", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["ไม่มี", "หดกลับเอง", "ต้องดันกลับ", "ดันกลับไม่ได้"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeKey === "GERD_THROAT" && (
              <div className="space-y-3 rounded-xl border border-border/50 bg-muted/30 p-3 text-xs">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[
                    ["globus", "เหมือนมีของติดคอ"],
                    ["heartburn", "แสบร้อนกลางอก"],
                    ["acidReflux", "เรอเปรี้ยว"],
                    ["throatClearing", "กระแอม"],
                    ["phlegm", "เสมหะ"],
                    ["bloating", "แน่นท้อง"],
                    ["dysphagia", "กลืนลำบาก / กลืนเจ็บ"],
                  ].map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(dataJson[k])}
                        onChange={(e) => setField(k, e.target.checked)}
                        className="h-4 w-4 accent-amber-600"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">อาหารมื้อสุดท้าย</Label>
                    <Input
                      type="time"
                      value={dataJson.lastMealTime || ""}
                      onChange={(e) => setField("lastMealTime", e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">เวลาเข้านอน</Label>
                    <Input
                      type="time"
                      value={dataJson.bedTime || ""}
                      onChange={(e) => setField("bedTime", e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <Label className="text-[11px]">อาหารที่สงสัยว่ากระตุ้น</Label>
                    <Input
                      value={dataJson.triggerFood || ""}
                      onChange={(e) => setField("triggerFood", e.target.value)}
                      placeholder="เช่น ของมัน, กาแฟ"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
                {mealGap !== null && (
                  <p className={cn("text-[11px] font-semibold", mealGap < 180 ? "text-amber-600" : "text-emerald-600")}>
                    ระยะห่างอาหารมื้อสุดท้ายก่อนนอน: {(mealGap / 60).toFixed(1)} ชั่วโมง
                    {mealGap < 180 ? " (น้อยกว่า 3 ชม.)" : " (เหมาะสม)"}
                  </p>
                )}
              </div>
            )}

            {activeKey === "BACK_HIP" && (
              <div className="space-y-3 rounded-xl border border-border/50 bg-muted/30 p-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">ตำแหน่งปวด</Label>
                    <select
                      value={dataJson.location || "หลังล่าง"}
                      onChange={(e) => setField("location", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["หลังล่าง", "สะโพกซ้าย", "สะโพกขวา", "หลังล่าง+สะโพก"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">นั่งต่อเนื่อง (นาที)</Label>
                    <Input
                      type="number"
                      min="0"
                      value={dataJson.sittingMinutes ?? ""}
                      onChange={(e) => setField("sittingMinutes", Number(e.target.value))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <Label className="text-[11px]">ผลหลังบริหาร</Label>
                    <select
                      value={dataJson.exerciseResult || "ดีขึ้น"}
                      onChange={(e) => setField("exerciseResult", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {["ดีขึ้น", "เท่าเดิม", "แย่ลง"].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["radiatingPain", "ปวดร้าวลงขา"],
                    ["numbness", "อาการชา"],
                    ["weakness", "อาการอ่อนแรง"],
                    ["saddleNumbnessOrIncontinence", "ชาหว่างขา / กลั้นขับถ่ายไม่ได้"],
                  ].map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(dataJson[k])}
                        onChange={(e) => setField(k, e.target.checked)}
                        className="h-4 w-4 accent-rose-600"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    placeholder="กิจกรรมที่อาจกระตุ้นอาการ"
                    value={dataJson.triggerActivity || ""}
                    onChange={(e) => setField("triggerActivity", e.target.value)}
                    className="h-9 text-xs"
                  />
                  <Input
                    placeholder="ท่าบริหารที่ทำ"
                    value={dataJson.exerciseDone || ""}
                    onChange={(e) => setField("exerciseDone", e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            )}

            {activeKey.startsWith("CUSTOM_") && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-border/50 bg-muted/30 p-3 sm:grid-cols-2">
                <Input
                  placeholder="รายละเอียดอาการ"
                  value={dataJson.detail || ""}
                  onChange={(e) => setField("detail", e.target.value)}
                  className="h-9 text-xs"
                />
                <Input
                  placeholder="ปัจจัยที่อาจกระตุ้น"
                  value={dataJson.trigger || ""}
                  onChange={(e) => setField("trigger", e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            )}

            <div className="flex gap-2">
              <Input
                placeholder="หมายเหตุเพิ่มเติม..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-9 text-xs"
              />
              <Button type="submit" disabled={saving} className="h-9 shrink-0 bg-amber-600 text-white hover:bg-amber-700">
                {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                บันทึกอาการ
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Recent symptom logs — filtered by selected symptom (with option to show all) */}
      <Card className="border-border/60 bg-card/90 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-sm font-bold">ประวัติการบันทึกอาการล่าสุด</CardTitle>
          <button
            type="button"
            onClick={() => setShowAllLogs((v) => !v)}
            className="shrink-0 rounded-full border border-border/60 bg-muted/60 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted transition"
          >
            {showAllLogs ? "แสดงเฉพาะที่เลือก" : "แสดงทั้งหมด"}
          </button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-amber-500" /></div>
          ) : logs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">ยังไม่มีประวัติการบันทึกอาการ</p>
          ) : (() => {
            const CATEGORY_META: Record<string, { label: string; dot: string; badge: string }> = {
              BOWEL_HEMORRHOID: {
                label: "ขับถ่าย / ริดสีดวง",
                dot: "bg-amber-500",
                badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
              },
              GERD_THROAT: {
                label: "กรดไหลย้อน / คอ",
                dot: "bg-sky-500",
                badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
              },
              BACK_HIP: {
                label: "หลัง / สะโพก",
                dot: "bg-rose-500",
                badge: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
              },
            }

            const formatThaiDate = (dateKey: string) => {
              if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey
              const [y, m, d] = dateKey.split("-").map(Number)
              return new Intl.DateTimeFormat("th-TH", {
                day: "numeric",
                month: "short",
                year: "2-digit",
              }).format(new Date(y, m - 1, d))
            }

            const summarizeLog = (log: any): string => {
              const d = (log.dataJson || {}) as Record<string, any>
              const parts: string[] = []
              if (log.categoryKey === "BOWEL_HEMORRHOID") {
                parts.push(d.hadBowelMovement ? "ขับถ่ายแล้ว" : "ไม่ได้ขับถ่าย")
                if (d.hadBowelMovement) {
                  if (d.bristolType) parts.push(`แบบที่ ${d.bristolType}`)
                  if (d.hardness) parts.push(String(d.hardness))
                  if (d.straining && d.straining !== "ไม่เบ่ง") parts.push(`เบ่ง${d.straining}`)
                  if (d.bleeding && d.bleeding !== "ไม่มี") parts.push(`เลือด: ${d.bleeding}`)
                  if (d.prolapse && d.prolapse !== "ไม่มี") parts.push(`ก้อนยื่น: ${d.prolapse}`)
                }
              } else if (log.categoryKey === "GERD_THROAT") {
                const flags: Array<[string, string]> = [
                  ["globus", "เหมือนมีของติดคอ"],
                  ["heartburn", "แสบร้อนกลางอก"],
                  ["acidReflux", "เรอเปรี้ยว"],
                  ["throatClearing", "กระแอม"],
                  ["phlegm", "เสมหะ"],
                  ["bloating", "แน่นท้อง"],
                  ["dysphagia", "กลืนลำบาก"],
                ]
                const active = flags.filter(([k]) => Boolean(d[k])).map(([, label]) => label)
                if (active.length > 0) parts.push(active.join(", "))
                if (d.triggerFood) parts.push(`กระตุ้น: ${d.triggerFood}`)
                if (d.lastMealTime && d.bedTime) parts.push(`มื้อเย็น ${d.lastMealTime} / นอน ${d.bedTime}`)
              } else if (log.categoryKey === "BACK_HIP") {
                if (d.location) parts.push(String(d.location))
                if (d.sittingMinutes) parts.push(`นั่ง ${d.sittingMinutes} นาที`)
                if (d.exerciseResult) parts.push(`หลังบริหาร: ${d.exerciseResult}`)
                const warns: Array<[string, string]> = [
                  ["radiatingPain", "ปวดร้าวลงขา"],
                  ["numbness", "ชา"],
                  ["weakness", "อ่อนแรง"],
                  ["saddleNumbnessOrIncontinence", "ชาหว่างขา/กลั้นไม่ได้"],
                ]
                const activeWarns = warns.filter(([k]) => Boolean(d[k])).map(([, label]) => label)
                if (activeWarns.length > 0) parts.push(activeWarns.join(", "))
                if (d.triggerActivity) parts.push(`กระตุ้น: ${d.triggerActivity}`)
              } else {
                if (d.detail) parts.push(String(d.detail))
                if (d.trigger) parts.push(`กระตุ้น: ${d.trigger}`)
              }
              return parts.join(" · ")
            }

            // Filter by selected symptom unless user toggles "แสดงทั้งหมด"
            const visibleLogs = showAllLogs
              ? logs.slice(0, 30)
              : logs.filter((l) => l.categoryKey === activeKey).slice(0, 20)

            if (visibleLogs.length === 0) {
              return (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  ยังไม่มีประวัติสำหรับอาการที่เลือก
                </p>
              )
            }

            // Group logs by categoryKey preserving order
            const grouped = new Map<string, any[]>()
            for (const log of visibleLogs) {
              const key = log.categoryKey || "OTHER"
              if (!grouped.has(key)) grouped.set(key, [])
              grouped.get(key)!.push(log)
            }

            const order = ["BOWEL_HEMORRHOID", "GERD_THROAT", "BACK_HIP"]
            const entries = Array.from(grouped.entries()).sort((a, b) => {
              const ia = order.indexOf(a[0])
              const ib = order.indexOf(b[0])
              if (ia === -1 && ib === -1) return a[0].localeCompare(b[0])
              if (ia === -1) return 1
              if (ib === -1) return -1
              return ia - ib
            })

            return (
              <div className="space-y-4">
                {entries.map(([key, items]) => {
                  const meta = CATEGORY_META[key] || {
                    label: items[0]?.template?.name || key.replace(/^CUSTOM_/, "อาการเพิ่มเติม"),
                    dot: "bg-slate-400",
                    badge: "bg-muted text-foreground",
                  }
                  return (
                    <div key={key} className="space-y-2">
                      <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
                        <div className="flex items-center gap-2">
                          <span className={cn("h-2.5 w-2.5 rounded-full", meta.dot)} />
                          <span className="text-xs font-bold text-foreground">{meta.label}</span>
                        </div>
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {items.length} รายการ
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {items.map((log) => {
                          const summary = summarizeLog(log)
                          return (
                            <div
                              key={log.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-border/50 bg-background/80 p-3 text-xs"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-foreground">
                                    {formatThaiDate(log.dateKey)}
                                  </span>
                                  {log.severity !== null && log.severity !== undefined && (
                                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", meta.badge)}>
                                      ระดับ {log.severity}/10
                                    </span>
                                  )}
                                </div>
                                {summary && (
                                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                                    {summary}
                                  </p>
                                )}
                                {log.note && (
                                  <p className="text-[11px] text-foreground/80">
                                    หมายเหตุ: {log.note}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDelete(log.id)}
                                className="shrink-0 rounded p-1 text-muted-foreground hover:text-rose-500"
                                title="ลบรายการ"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </CardContent>
      </Card>
    </div>
  )
}
