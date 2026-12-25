"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { signOut } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Loader2,
  Settings,
  UserCircle,
  Bell,
  Lock,
  LogOut,
  Upload,
  Trash2,
  ChevronRight,
} from "lucide-react"
import { toast } from "sonner"
import { NotificationSettings } from "@/components/settings/NotificationSettings"
import { cn } from "@/lib/utils"

type SettingsData = {
  name?: string | null
  image?: string | null
  birthDate?: string | null
  monthlyIncome: number
  currency: string
}

const SETTINGS_TABS = [
  { id: "profile", label: "ข้อมูลส่วนตัว", icon: UserCircle },
  { id: "notifications", label: "แจ้งเตือน", icon: Bell },
  { id: "security", label: "ความปลอดภัย", icon: Lock },
] as const

type TabId = (typeof SETTINGS_TABS)[number]["id"]

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>("profile")
  const [uploading, setUploading] = useState(false)
  const [tempImage, setTempImage] = useState<string | null>(null)

  // App Lock PIN state
  const [newPin, setNewPin] = useState("")
  const [confirmPin, setConfirmPin] = useState("")
  const [updatingPin, setUpdatingPin] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/settings")
      if (res.ok) setData(await res.json())
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error("ขนาดไฟล์รูปภาพต้องไม่เกิน 5MB")
      return
    }
    setUploading(true)
    const fd = new FormData()
    fd.append("file", file)
    try {
      const res = await fetch("/api/upload", { method: "POST", body: fd })
      if (!res.ok) throw new Error()
      const json = await res.json()
      setTempImage(json.url)
      toast.success("อัปโหลดรูปภาพแล้ว กด “บันทึกการตั้งค่า” เพื่อยืนยัน")
    } catch {
      toast.error("อัปโหลดรูปภาพไม่สำเร็จ")
    } finally {
      setUploading(false)
    }
  }

  const saveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true)
    const fd = new FormData(e.currentTarget)
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          image: tempImage !== null ? tempImage : data?.image ?? null,
          birthDate: fd.get("birthDate") || null,
          monthlyIncome: data?.monthlyIncome || 0,
          currency: fd.get("currency"),
        }),
      })
      if (!res.ok) throw new Error()
      const updated = await res.json()
      setData(updated)
      setTempImage(null)
      toast.success("บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว")
      window.dispatchEvent(new Event("profile-updated"))
    } catch {
      toast.error("บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPin.length < 4) {
      toast.error("PIN ล็อกแอปต้องมีอย่างน้อย 4 ตัวอักษร/ตัวเลข")
      return
    }
    if (newPin !== confirmPin) {
      toast.error("PIN ใหม่และยืนยัน PIN ไม่ตรงกัน")
      return
    }
    setUpdatingPin(true)
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPin }),
      })
      if (res.ok) {
        toast.success("อัปเดต PIN ล็อกแอปเรียบร้อยแล้ว")
        setNewPin("")
        setConfirmPin("")
        sessionStorage.setItem("app_unlocked", "true")
      } else {
        const err = await res.json().catch(() => ({}))
        toast.error(err.error || "อัปเดต PIN ไม่สำเร็จ")
      }
    } catch {
      toast.error("เกิดข้อผิดพลาดในการเชื่อมต่อ")
    } finally {
      setUpdatingPin(false)
    }
  }

  const handleLogout = async () => {
    if (!confirm("ต้องการออกจากระบบใช่หรือไม่?")) return
    sessionStorage.removeItem("app_unlocked")
    await signOut({ callbackUrl: "/login" })
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
      </div>
    )
  }

  const previewImage = tempImage !== null ? tempImage : data?.image || ""
  const ageYears = data?.birthDate
    ? Math.floor((Date.now() - new Date(data.birthDate).getTime()) / 31_557_600_000)
    : null

  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-in fade-in duration-300">
      {/* Header (fixed icon inline alignment) */}
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          <Settings className="h-6 w-6 text-emerald-500 sm:h-7 sm:w-7" />
          ตั้งค่าระบบ
        </h1>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          จัดการข้อมูลส่วนตัว การแจ้งเตือน และความปลอดภัยของบัญชี
        </p>
      </div>

      {/* Horizontal Pill Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-border/60 bg-card/85 p-1.5 shadow-sm">
        {SETTINGS_TABS.map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "flex flex-1 min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm",
                active
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === "profile" && (
        <div className="space-y-4">
          <Card className="border-border/60 bg-card/90 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold">ข้อมูลส่วนตัว</CardTitle>
              <CardDescription className="text-xs">
                ข้อมูลวันเกิดจะใช้คำนวณอายุและอัตราการเผาผลาญในหน้าสุขภาพอัตโนมัติ
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveSettings} className="space-y-4">
                {/* Avatar Row */}
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/50 bg-muted/30 p-3.5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-emerald-500/40 bg-background">
                    {previewImage ? (
                      <img src={previewImage} alt="Profile" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <UserCircle className="h-9 w-9" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted">
                        {uploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        เลือกรูปภาพ
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleUploadImage}
                          className="hidden"
                          disabled={uploading}
                        />
                      </label>
                      {previewImage && (
                        <button
                          type="button"
                          onClick={() => setTempImage("")}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบรูป
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">รองรับ JPEG, PNG, WEBP ไม่เกิน 5MB</p>
                  </div>
                </div>

                {/* Name */}
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs font-semibold">
                    ชื่อ-นามสกุล
                  </Label>
                  <Input
                    id="name"
                    name="name"
                    defaultValue={data?.name || ""}
                    placeholder="ชื่อที่แสดงในระบบ"
                    className="h-10"
                  />
                </div>

                {/* Birth Date & Currency aligned cleanly */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="birthDate" className="text-xs font-semibold">
                      วันเกิด {ageYears !== null ? `(อายุ ${ageYears} ปี)` : ""}
                    </Label>
                    <Input
                      id="birthDate"
                      name="birthDate"
                      type="date"
                      defaultValue={
                        data?.birthDate
                          ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(
                              new Date(data.birthDate)
                            )
                          : ""
                      }
                      className="h-10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="currency" className="text-xs font-semibold">
                      สกุลเงินหลัก
                    </Label>
                    <select
                      id="currency"
                      name="currency"
                      defaultValue={data?.currency || "THB"}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                    >
                      <option value="THB">THB - บาทไทย (฿)</option>
                      <option value="USD">USD - ดอลลาร์สหรัฐ ($)</option>
                    </select>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  บันทึกการตั้งค่า
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Quick link to moved Recurring Finance section */}
          <Link
            href="/finance/transactions"
            className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/90 px-4 py-3.5 text-xs shadow-sm transition hover:border-emerald-500/40"
          >
            <div>
              <p className="font-bold text-foreground">จัดการรายการประจำ / มาตรฐานการเงิน</p>
              <p className="text-muted-foreground">ย้ายไปอยู่ที่หน้ารายรับ-รายจ่าย (`/finance/transactions`)</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>

          {/* Logout Button */}
          <Button
            type="button"
            variant="outline"
            onClick={handleLogout}
            className="h-11 w-full rounded-xl border-rose-500/30 text-sm font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="mr-2 h-4 w-4" />
            ออกจากระบบ
          </Button>
        </div>
      )}

      {/* Tab 2: Notifications */}
      {activeTab === "notifications" && <NotificationSettings />}

      {/* Tab 3: Security (App Lock PIN) */}
      {activeTab === "security" && (
        <div className="space-y-4">
          <Card className="border-border/60 bg-card/90 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Lock className="h-4 w-4 text-emerald-500" />
                ตั้งค่า PIN ล็อกแอป
              </CardTitle>
              <CardDescription className="text-xs">
                ใช้สำหรับปลดล็อกหน้าจออัตโนมัติเมื่อไม่ได้ใช้งานเกิน 5 นาที (คนละรหัสกับรหัสผ่านหน้าเข้าสู่ระบบ `/login`)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpdatePin} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="newPin" className="text-xs font-semibold">
                    PIN ใหม่ (อย่างน้อย 4 ตัว)
                  </Label>
                  <Input
                    id="newPin"
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="กรอก PIN ใหม่..."
                    required
                    className="h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPin" className="text-xs font-semibold">
                    ยืนยัน PIN ใหม่
                  </Label>
                  <Input
                    id="confirmPin"
                    type="password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="กรอก PIN ใหม่อีกครั้ง..."
                    required
                    className="h-10"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={updatingPin}
                  className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  {updatingPin ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  บันทึก PIN ล็อกแอป
                </Button>
              </form>
            </CardContent>
          </Card>

          <Button
            type="button"
            variant="outline"
            onClick={handleLogout}
            className="h-11 w-full rounded-xl border-rose-500/30 text-sm font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="mr-2 h-4 w-4" />
            ออกจากระบบ
          </Button>
        </div>
      )}
    </div>
  )
}
