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
    pillClass: "bg-indigo-500/12 dark:bg-indigo-400/15",
  },
  {
    href: "/todo",
    label: "งาน",
    icon: ListTodo,
    match: (p: string) => p.startsWith("/todo"),
    activeClass: "text-violet-600 dark:text-violet-400",
    pillClass: "bg-violet-500/12 dark:bg-violet-400/15",
  },
  {
    href: "/finance",
    label: "การเงิน",
    icon: Wallet,
    match: (p: string) => p.startsWith("/finance"),
    activeClass: "text-emerald-600 dark:text-emerald-400",
    pillClass: "bg-emerald-500/12 dark:bg-emerald-400/15",
  },
  {
    href: "/health",
    label: "สุขภาพ",
    icon: Heart,
    match: (p: string) => p.startsWith("/health"),
    activeClass: "text-amber-600 dark:text-amber-400",
    pillClass: "bg-amber-500/12 dark:bg-amber-400/15",
  },
  {
    href: "/study",
    label: "การเรียน",
    icon: GraduationCap,
    match: (p: string) => p.startsWith("/study"),
    activeClass: "text-sky-600 dark:text-sky-400",
    pillClass: "bg-sky-500/12 dark:bg-sky-400/15",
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/90 backdrop-blur-xl md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {navItems.map((item) => {
          const active = item.match(pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors active:scale-95",
                active ? item.activeClass : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                  active ? item.pillClass : "bg-transparent"
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className={cn("leading-none", active && "font-semibold")}>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
