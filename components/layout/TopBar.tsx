"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { useEffect, useState, useRef, useCallback } from "react"
import {
  Moon,
  Sun,
  Bell,
  Home,
  Wallet,
  Heart,
  GraduationCap,
  ListTodo,
  Settings,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  PiggyBank,
  TrendingUp,
  Calculator,
  Target,
  Umbrella,
  Scale,
  Activity,
  Dumbbell,
  BookOpen,
  Calendar,
  Trophy,
  Landmark,
  RefreshCw,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { getActiveModule, type ModuleType } from "./ModuleSwitcher"

const CACHE_TTL = 60_000

const primaryNav: Array<{
  id: Exclude<ModuleType, "settings">
  label: string
  href: string
  icon: typeof Home
  activeClass: string
  iconColor: string
}> = [
  {
    id: "home",
    label: "หน้าหลัก",
    href: "/",
    icon: Home,
    activeClass: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border-indigo-500/25 shadow-sm",
    iconColor: "text-indigo-600 dark:text-indigo-400",
  },
  {
    id: "todo",
    label: "งานวันนี้",
    href: "/todo",
    icon: ListTodo,
    activeClass: "bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/25 shadow-sm",
    iconColor: "text-violet-600 dark:text-violet-400",
  },
  {
    id: "finance",
    label: "การเงิน",
    href: "/finance",
    icon: Wallet,
    activeClass: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 shadow-sm",
    iconColor: "text-emerald-600 dark:text-emerald-400",
  },
  {
    id: "health",
    label: "สุขภาพ",
    href: "/health",
    icon: Heart,
    activeClass: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25 shadow-sm",
    iconColor: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "study",
    label: "การเรียน",
    href: "/study",
    icon: GraduationCap,
    activeClass: "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/25 shadow-sm",
    iconColor: "text-sky-600 dark:text-sky-400",
  },
]

const subNavMap: Partial<
  Record<
    ModuleType,
    Array<{ label: string; href: string; icon: typeof Home; exact?: boolean }>
  >
> = {
  finance: [
    { label: "ภาพรวม", href: "/finance", icon: LayoutDashboard, exact: true },
    { label: "รายรับ-จ่าย", href: "/finance/transactions", icon: Receipt },
    { label: "หนี้สิน", href: "/finance/debt", icon: Landmark },
    { label: "เงินออม", href: "/finance/savings", icon: PiggyBank },
    { label: "ลงทุน", href: "/finance/investments", icon: TrendingUp },
    { label: "ภาษี", href: "/finance/tax-planner", icon: Calculator },
    { label: "เกษียณ", href: "/finance/retirement", icon: Umbrella },
  ],
  health: [
    { label: "ภาพรวม", href: "/health", icon: LayoutDashboard, exact: true },
    { label: "ร่างกาย", href: "/health/log", icon: Scale },
    { label: "แคลอรี", href: "/health/calories", icon: Activity },
    { label: "ออกกำลังกาย", href: "/health/workouts", icon: Dumbbell },
    { label: "เป้าหมาย", href: "/health/goals", icon: Target },
  ],
  study: [
    { label: "ภาพรวม", href: "/study", icon: LayoutDashboard, exact: true },
    { label: "หนังสือ", href: "/study/books", icon: BookOpen },
    { label: "ความคืบหน้า", href: "/study/progress", icon: TrendingUp },
    { label: "ตารางอ่าน", href: "/study/schedule", icon: Calendar },
    { label: "คะแนนสอบ", href: "/study/scores", icon: Trophy },
  ],
}

export function TopBar() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const pathname = usePathname()
  const activeModule = getActiveModule(pathname)

  const [notifOpen, setNotifOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [notifications, setNotifications] = useState<any[]>([])
  const [userProfile, setUserProfile] = useState<{ name: string | null; image: string | null } | null>(null)

  const lastProfileFetch = useRef(0)
  const lastNotifFetch = useRef(0)
  const profileFetched = useRef(false)

  const fetchProfile = useCallback(async (force = false) => {
    const now = Date.now()
    if (!force && profileFetched.current && now - lastProfileFetch.current < CACHE_TTL) return
    try {
      const res = await fetch("/api/settings")
      if (res.ok) {
        const data = await res.json()
        setUserProfile({ name: data.name, image: data.image })
        lastProfileFetch.current = now
        profileFetched.current = true
      }
    } catch (e) {
      console.error("Failed to load profile:", e)
    }
  }, [])

  const fetchNotifications = useCallback(async (force = false) => {
    const now = Date.now()
    if (!force && lastNotifFetch.current > 0 && now - lastNotifFetch.current < CACHE_TTL) return
    try {
      const res = await fetch("/api/notifications")
      if (res.ok) {
        setNotifications(await res.json())
        lastNotifFetch.current = now
      }
    } catch (e) {
      console.error("Failed to load notifications:", e)
    }
  }, [])

  useEffect(() => {
    fetchProfile()
    const timer = setTimeout(() => fetchNotifications(), 500)

    const handleProfileUpdate = () => {
      fetchProfile(true)
      fetchNotifications(true)
    }
    window.addEventListener("profile-updated", handleProfileUpdate)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("profile-updated", handleProfileUpdate)
    }
  }, [fetchProfile, fetchNotifications])

  useEffect(() => {
    if (notifOpen) {
      fetchNotifications()
    }
  }, [notifOpen, fetchNotifications])

  useEffect(() => setMounted(true), [])

  // Hide top bar on auth pages
  if (pathname.startsWith("/login")) {
    return null
  }

  const getInitials = (nameStr: string | null | undefined) => {
    if (!nameStr) return "U"
    const trimmed = nameStr.trim()
    if (!trimmed) return "U"
    const parts = trimmed.split(/\s+/)
    if (parts.length >= 2) {
      return ((parts[0][0] || "") + (parts[1][0] || "")).toUpperCase()
    }
    return trimmed.slice(0, 2).toUpperCase()
  }

  const handleGlobalRefresh = () => {
    setRefreshing(true)
    window.dispatchEvent(new Event("profile-updated"))
    setTimeout(() => {
      window.location.reload()
    }, 150)
  }

  // Dynamic logo & active sub-pill styling per module
  let logoGradient = "from-indigo-500 to-purple-600"
  let avatarGradient = "from-indigo-400 to-purple-500"
  let avatarText = "text-indigo-600 dark:text-indigo-400"
  let subActiveClass = "bg-indigo-600 text-white shadow-sm"

  if (activeModule === "finance") {
    logoGradient = "from-emerald-400 to-teal-600"
    avatarGradient = "from-emerald-400 to-teal-500"
    avatarText = "text-emerald-600 dark:text-emerald-400"
    subActiveClass = "bg-emerald-600 text-white shadow-sm"
  } else if (activeModule === "health") {
    logoGradient = "from-amber-400 to-orange-500"
    avatarGradient = "from-amber-400 to-orange-500"
    avatarText = "text-amber-600 dark:text-amber-400"
    subActiveClass = "bg-amber-500 text-white shadow-sm"
  } else if (activeModule === "study") {
    logoGradient = "from-sky-400 to-blue-600"
    avatarGradient = "from-sky-400 to-blue-500"
    avatarText = "text-sky-600 dark:text-sky-400"
    subActiveClass = "bg-sky-600 text-white shadow-sm"
  } else if (activeModule === "todo") {
    logoGradient = "from-violet-400 to-purple-600"
    avatarGradient = "from-violet-400 to-fuchsia-500"
    avatarText = "text-violet-600 dark:text-violet-400"
    subActiveClass = "bg-violet-600 text-white shadow-sm"
  }

  const subNavItems = subNavMap[activeModule] || []
  const hasUnread = notifications.some((n) => n.id !== "life-welcome")

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-xl">
      {/* Row 1: Brand + Primary Module Switcher Pills + Utilities */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-3.5 sm:px-6">
        {/* Left: Logo */}
        <a href="/" className="flex shrink-0 items-center gap-2.5 group min-h-[44px]">
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br shadow-sm transition-transform duration-200 group-hover:scale-105",
              logoGradient
            )}
          >
            {activeModule === "finance" && <Wallet className="h-4.5 w-4.5 text-white" />}
            {activeModule === "health" && <Heart className="h-4.5 w-4.5 text-white" />}
            {activeModule === "study" && <GraduationCap className="h-4.5 w-4.5 text-white" />}
            {activeModule === "todo" && <ListTodo className="h-4.5 w-4.5 text-white" />}
            {(activeModule === "home" || activeModule === "settings") && (
              <Home className="h-4.5 w-4.5 text-white" />
            )}
          </div>
          <span className="text-lg font-black tracking-tight text-foreground">
            LiveMyLife
          </span>
        </a>

        {/* Center: Primary Top Navigation Buttons (Desktop & Tablet) */}
        <nav
          aria-label="สลับหน้าหลัก"
          className="hidden md:flex items-center gap-1 rounded-2xl border border-border/60 bg-muted/50 p-1"
        >
          {primaryNav.map((item) => {
            const isActive = activeModule === item.id
            const Icon = item.icon
            const linkClasses = cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-transparent px-3.5 py-2 text-xs font-semibold transition-all duration-200",
              isActive
                ? item.activeClass
                : "text-muted-foreground hover:bg-background/70 hover:text-foreground"
            )
            return item.href === "/" ? (
              <a key={item.id} href="/" className={linkClasses}>
                <Icon className={cn("h-4 w-4 shrink-0", isActive ? item.iconColor : "text-muted-foreground")} />
                <span>{item.label}</span>
              </a>
            ) : (
              <Link key={item.id} href={item.href} prefetch={false} className={linkClasses}>
                <Icon className={cn("h-4 w-4 shrink-0", isActive ? item.iconColor : "text-muted-foreground")} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Right: Utilities */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleGlobalRefresh}
            aria-label="รีเฟรชข้อมูลทั้งหน้า"
            title="รีเฟรช"
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
          >
            <RefreshCw className={cn("h-4.5 w-4.5", refreshing && "animate-spin text-emerald-500")} />
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(!notifOpen)}
            aria-label="แจ้งเตือน"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Bell className="h-4.5 w-4.5" />
            {hasUnread && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-background" />
            )}
          </button>

          {mounted && (
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="สลับธีม"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
          )}

          <Link
            href="/settings"
            aria-label="ตั้งค่า"
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl transition-colors",
              pathname === "/settings"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Settings className="h-4.5 w-4.5" />
          </Link>

          <Link
            href="/settings"
            className={`ml-0.5 h-9 w-9 overflow-hidden rounded-full bg-gradient-to-tr ${avatarGradient} p-[2px] shadow-sm transition hover:shadow-md`}
            title={userProfile?.name || "โปรไฟล์"}
          >
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-background text-xs font-bold">
              {userProfile?.image ? (
                <img src={userProfile.image} alt="Profile" className="h-full w-full rounded-full object-cover" />
              ) : (
                <span className={avatarText}>{getInitials(userProfile?.name)}</span>
              )}
            </div>
          </Link>
        </div>
      </div>

      {/* Row 2: Sub-page Switcher Pills (shown when inside Finance / Health / Study) */}
      {subNavItems.length > 0 && (
        <div className="border-t border-border/40 bg-muted/25">
          <nav
            aria-label="เมนูย่อย"
            className="mx-auto flex max-w-7xl flex-nowrap items-center gap-1.5 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:px-6 sm:py-2"
          >
            {subNavItems.map((sub) => {
              const active = sub.exact
                ? pathname === sub.href
                : pathname === sub.href || pathname.startsWith(`${sub.href}/`)
              const SubIcon = sub.icon
              return (
                <Link
                  key={sub.href}
                  href={sub.href}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-all duration-150 active:scale-95 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs",
                    active
                      ? subActiveClass
                      : "bg-background/70 text-muted-foreground ring-1 ring-border/50 hover:bg-background hover:text-foreground"
                  )}
                >
                  <SubIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{sub.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      )}

      {/* Notifications Dropdown */}
      {notifOpen && <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />}
      {notifOpen && (
        <div className="fixed right-3.5 top-16 z-50 w-80 max-w-[calc(100vw-1.75rem)] rounded-2xl border border-border/60 bg-card/95 p-4 shadow-xl backdrop-blur-xl sm:right-6 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="mb-2 flex items-center justify-between border-b border-border/50 pb-2">
            <span className="text-xs font-bold text-foreground">การแจ้งเตือน</span>
            <button
              type="button"
              onClick={() => setNotifOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              ปิด
            </button>
          </div>
          <div className="max-h-64 space-y-2.5 overflow-y-auto divide-y divide-border/40">
            {notifications.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">ไม่มีการแจ้งเตือนใหม่</p>
            ) : (
              notifications.map((n, idx) => (
                <div key={n.id} className={cn("flex items-start gap-2.5 text-xs", idx > 0 && "pt-2.5")}>
                  <span className="text-base leading-none">
                    {n.type === "finance"
                      ? "💰"
                      : n.type === "health"
                      ? "💪"
                      : n.type === "study"
                      ? "📚"
                      : n.type === "todo"
                      ? "✅"
                      : "🔔"}
                  </span>
                  <div className="flex-1 space-y-0.5">
                    <p
                      className={cn(
                        "font-semibold",
                        n.severity === "error"
                          ? "text-rose-500"
                          : n.severity === "warning"
                          ? "text-amber-500"
                          : "text-foreground"
                      )}
                    >
                      {n.title}
                    </p>
                    <p className="text-[11px] leading-normal text-muted-foreground">{n.desc}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </header>
  )
}
