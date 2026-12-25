"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FileText, Calendar, Download, Plus, Trash2, Loader2 } from "lucide-react"
import { toast } from "sonner"

export function HealthCheckupTab({ onChanged }: { onChanged?: () => void }) {
  const [records, setRecords] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // New medical record
  const [recType, setRecType] = useState("VISIT")
  const [recTitle, setRecTitle] = useState("")
  const [recFacility, setRecFacility] = useState("")
  const [systolic, setSystolic] = useState("")
  const [diastolic, setDiastolic] = useState("")
  const [pulse, setPulse] = useState("")
  const [recNote, setRecNote] = useState("")

  // New appointment
  const [apptTitle, setApptTitle] = useState("")
  const [apptAt, setApptAt] = useState("")
  const [apptFacility, setApptFacility] = useState("")

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/health/records")
      if (res.ok) {
        const d = await res.json()
        setRecords(d.records || [])
        setAppointments(d.appointments || [])
      }
    } catch {
      toast.error("โหลดประวัติการตรวจไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const addRecord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!recTitle.trim()) return
    try {
      const res = await fetch("/api/health/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType: recType,
          title: recTitle.trim(),
          facility: recFacility.trim() || null,
          systolic: systolic ? Number(systolic) : null,
          diastolic: diastolic ? Number(diastolic) : null,
          pulse: pulse ? Number(pulse) : null,
          note: recNote.trim() || null,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("บันทึกประวัติการตรวจแล้ว")
      setRecTitle("")
      setRecFacility("")
      setSystolic("")
      setDiastolic("")
      setPulse("")
      setRecNote("")
      loadData()
      onChanged?.()
    } catch {
      toast.error("บันทึกไม่สำเร็จ")
    }
  }

  const addAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!apptTitle.trim() || !apptAt) return
    try {
      const res = await fetch("/api/health/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "APPOINTMENT",
          title: apptTitle.trim(),
          appointmentAt: apptAt,
          facility: apptFacility.trim() || null,
          status: "UPCOMING",
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("เพิ่มนัดหมายแพทย์แล้ว")
      setApptTitle("")
      setApptAt("")
      setApptFacility("")
      loadData()
      onChanged?.()
    } catch {
      toast.error("เพิ่มนัดหมายไม่สำเร็จ")
    }
  }

  const typeLabel: Record<string, string> = {
    VISIT: "พบแพทย์",
    LAB: "ผลตรวจเลือด/แล็บ",
    BLOOD_PRESSURE: "ความดันโลหิต/ชีพจร",
    HISTORY: "ประวัติโรค",
    TREATMENT: "ประวัติการรักษา",
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          เก็บประวัติพบแพทย์ ผลตรวจเลือด ความดันโลหิต และนัดหมายแพทย์ (ข้อมูลส่วนตัวเฉพาะบัญชีนี้)
        </p>
        <Button
          size="sm"
          variant="outline"
          className="h-9"
          onClick={() => window.open("/api/health/export", "_blank")}
        >
          <Download className="mr-1.5 h-4 w-4" /> Export CSV พบแพทย์
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Appointments */}
        <Card className="border-sky-500/25 bg-card/90 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Calendar className="h-5 w-5 text-sky-500" />
              นัดหมายแพทย์
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={addAppointment} className="space-y-2">
              <Input
                placeholder="หัวข้อนัดหมาย (เช่น ตรวจริดสีดวง / ส่องกล้อง)"
                value={apptTitle}
                onChange={(e) => setApptTitle(e.target.value)}
                required
                className="h-9 text-xs"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  type="datetime-local"
                  value={apptAt}
                  onChange={(e) => setApptAt(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
                <Input
                  placeholder="โรงพยาบาล/คลินิก"
                  value={apptFacility}
                  onChange={(e) => setApptFacility(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <Button type="submit" size="sm" className="h-9 bg-sky-600 text-white hover:bg-sky-700">
                <Plus className="mr-1 h-4 w-4" /> เพิ่มนัดหมาย
              </Button>
            </form>

            {loading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-sky-500" /></div>
            ) : appointments.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">ยังไม่มีนัดหมายแพทย์</p>
            ) : (
              <div className="space-y-2">
                {appointments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{a.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(a.appointmentAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
                        {a.facility ? ` · ${a.facility}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/health/records?kind=APPOINTMENT&id=${a.id}`, { method: "DELETE" })
                        loadData()
                        onChanged?.()
                      }}
                      className="text-muted-foreground hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Medical Records */}
        <Card className="border-border/60 bg-card/90 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <FileText className="h-5 w-5 text-emerald-500" />
              บันทึกผลตรวจ & ประวัติการรักษา
            </CardTitle>
            <CardDescription className="text-xs">รองรับความดัน ชีพจร และผลตรวจสุขภาพ</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={addRecord} className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={recType}
                  onChange={(e) => setRecType(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {Object.entries(typeLabel).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <Input
                  placeholder="ชื่อรายการตรวจ *"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input type="number" placeholder="SYS (เช่น 120)" value={systolic} onChange={(e) => setSystolic(e.target.value)} className="h-9 text-xs" />
                <Input type="number" placeholder="DIA (เช่น 80)" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} className="h-9 text-xs" />
                <Input type="number" placeholder="ชีพจร" value={pulse} onChange={(e) => setPulse(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input placeholder="สถานพยาบาล" value={recFacility} onChange={(e) => setRecFacility(e.target.value)} className="h-9 text-xs" />
                <Input placeholder="รายละเอียด / ผลตรวจ" value={recNote} onChange={(e) => setRecNote(e.target.value)} className="h-9 text-xs" />
              </div>
              <Button type="submit" size="sm" className="h-9 bg-emerald-600 text-white hover:bg-emerald-700">
                <Plus className="mr-1 h-4 w-4" /> บันทึกผลตรวจ
              </Button>
            </form>

            {records.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">ยังไม่มีประวัติการตรวจ</p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {records.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {r.title}{" "}
                        <span className="font-normal text-muted-foreground">({typeLabel[r.recordType] || r.recordType})</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(r.recordedAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })}
                        {r.systolic && r.diastolic ? ` · BP ${r.systolic}/${r.diastolic}` : ""}
                        {r.pulse ? ` · HR ${r.pulse}` : ""}
                      </p>
                      {r.note && <p className="text-[11px] text-muted-foreground">{r.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/health/records?id=${r.id}`, { method: "DELETE" })
                        loadData()
                      }}
                      className="text-muted-foreground hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
