"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Wallet, Heart, GraduationCap, ListTodo } from "lucide-react"
import { cn } from "@/lib/utils"

const navItems = [
  {
    href: "/",
    label: "หน้าหลัก",
    icon: Home,
    match: (p: string) => p === "/",
    activeClass: "text-indigo-600 dark:text-indigo-400",
    pillClass: "bg-indigo-500/15 dark:bg-indigo-400/20",
  },
  {
    href: "/todo",
    label: "งาน",
    icon: ListTodo,
    match: (p: string) => p.startsWith("/todo"),
    activeClass: "text-violet-600 dark:text-violet-400",
    pillClass: "bg-violet-500/15 dark:bg-violet-400/20",
  },
  {
    href: "/finance",
    label: "การเงิน",
    icon: Wallet,
    match: (p: string) => p.startsWith("/finance"),
    activeClass: "text-emerald-600 dark:text-emerald-400",
    pillClass: "bg-emerald-500/15 dark:bg-emerald-400/20",
  },
  {
    href: "/health",
    label: "สุขภาพ",
    icon: Heart,
    match: (p: string) => p.startsWith("/health"),
    activeClass: "text-amber-600 dark:text-amber-400",
    pillClass: "bg-amber-500/15 dark:bg-amber-400/20",
  },
  {
    href: "/study",
    label: "การเรียน",
    icon: GraduationCap,
    match: (p: string) => p.startsWith("/study"),
    activeClass: "text-sky-600 dark:text-sky-400",
    pillClass: "bg-sky-500/15 dark:bg-sky-400/20",
  },
] as const

export function MobileBottomNav() {
  const pathname = usePathname()

  // Hide on auth pages
  if (pathname.startsWith("/login")) {
    return null
  }

  return (
    <nav
      aria-label="เมนูหลัก"
      style={{ bottom: "max(14px, calc(env(safe-area-inset-bottom) + 8px))" }}
      className="pointer-events-auto fixed inset-x-3 z-[200] mx-auto max-w-md rounded-2xl border border-border/80 bg-card shadow-2xl shadow-black/15 md:hidden"
    >
      <div className="grid h-[64px] grid-cols-5 items-stretch px-1">
        {navItems.map((item) => {
          const active = item.match(pathname)
          const Icon = item.icon
          const classes = cn(
            "relative flex h-full w-full cursor-pointer touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium",
            active ? item.activeClass : "text-muted-foreground"
          )
          const content = (
            <>
              <span
                className={cn(
                  "flex h-8 w-12 items-center justify-center rounded-full",
                  active ? item.pillClass : "bg-transparent"
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className={cn("leading-none", active && "font-bold")}>{item.label}</span>
            </>
          )
          return item.href === "/" ? (
            <a key={item.href} href="/" className={classes}>
              {content}
            </a>
          ) : (
            <Link key={item.href} href={item.href} prefetch={false} className={classes}>
              {content}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
