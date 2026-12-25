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
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-[100] border-t border-border/70 bg-background/95 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur-xl md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-[74px] max-w-lg grid-cols-5 items-stretch px-1">
        {navItems.map((item) => {
          const active = item.match(pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex h-full min-h-[60px] w-full touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-transform active:scale-95 active:bg-muted/60",
                active ? item.activeClass : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                  active ? item.pillClass : "bg-transparent"
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className={cn("leading-none", active && "font-bold")}>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
