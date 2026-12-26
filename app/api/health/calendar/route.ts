import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { BANGKOK_OFFSET_MS, getBkkDateKey } from "@/lib/health-management"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const params = new URL(req.url).searchParams
  const today = getBkkDateKey()
  const year = Number(params.get("year")) || Number(today.slice(0, 4))
  const month = Number(params.get("month")) || Number(today.slice(5, 7))
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()

  const startKey = `${year}-${String(month).padStart(2, "0")}-01`
  const endKey = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`
  const startInstant = new Date(Date.UTC(year, month - 1, 1) - BANGKOK_OFFSET_MS)
  const endInstant = new Date(Date.UTC(year, month, 1) - BANGKOK_OFFSET_MS - 1)

  try {
    const [waters, sleeps, symptoms, medLogs, workouts] = await Promise.all([
      prisma.waterLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: endKey } } }),
      prisma.sleepLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: endKey } } }),
      prisma.symptomLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: endKey } } }),
      prisma.medicationLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: endKey } } }),
      prisma.workoutLog.findMany({ where: { userId, date: { gte: startInstant, lte: endInstant } } }),
    ])

    const map: Record<string, {
      waterMl: number
      sleepMin: number
      bm: boolean
      bleeding: boolean
      gerd: boolean
      backPain: boolean
      medTaken: number
      workout: boolean
      hasAnyLog: boolean
    }> = {}

    const ensure = (k: string) => {
      if (!map[k]) {
        map[k] = {
          waterMl: 0,
          sleepMin: 0,
          bm: false,
          bleeding: false,
          gerd: false,
          backPain: false,
          medTaken: 0,
          workout: false,
          hasAnyLog: false,
        }
      }
      return map[k]
    }

    for (const w of waters) {
      const e = ensure(w.dateKey)
      e.waterMl += w.amountMl
      e.hasAnyLog = true
    }
    for (const s of sleeps) {
      const e = ensure(s.dateKey)
      e.sleepMin += s.durationMinutes
      e.hasAnyLog = true
    }
    for (const sy of symptoms) {
      const e = ensure(sy.dateKey)
      e.hasAnyLog = true
      const d = (sy.dataJson || {}) as Record<string, unknown>
      if (sy.categoryKey === "BOWEL_HEMORRHOID") {
        if (d.hadBowelMovement !== false) e.bm = true
        if (d.bleeding && d.bleeding !== "ไม่มี") e.bleeding = true
      } else if (sy.categoryKey === "GERD_THROAT") {
        e.gerd = true
      } else if (sy.categoryKey === "BACK_HIP") {
        e.backPain = true
      }
    }
    for (const m of medLogs) {
      if (m.status === "TAKEN") {
        const e = ensure(m.dateKey)
        e.medTaken += 1
        e.hasAnyLog = true
      }
    }
    for (const wk of workouts) {
      const k = getBkkDateKey(new Date(wk.date))
      const e = ensure(k)
      e.workout = true
      e.hasAnyLog = true
    }

    return NextResponse.json({ year, month, daysInMonth, days: map })
  } catch {
    return NextResponse.json({ error: "Failed to load health calendar" }, { status: 500 })
  }
}
