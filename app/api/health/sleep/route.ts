import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { calcSleepDurationMinutes, getBkkDateKey, shiftDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const sleepSchema = z.object({
  id: z.string().optional(),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isNap: z.boolean().default(false),
  bedTime: z.string().nullable().optional(),
  sleepTime: z.string().nullable().optional(),
  wakeTime: z.string().nullable().optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  quality: z.number().int().min(1).max(5).nullable().optional(),
  daytimeSleepiness: z.number().int().min(1).max(5).nullable().optional(),
  note: z.string().nullable().optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const dateKey = new URL(req.url).searchParams.get("date") || getBkkDateKey()
  const startKey = shiftDateKey(dateKey, -29)

  try {
    const [profile, logs] = await Promise.all([
      prisma.healthProfile.findUnique({
        where: { userId },
        select: { sleepGoalMinutes: true, targetBedtime: true, currentBedtime: true, wakeTime: true },
      }),
      prisma.sleepLog.findMany({
        where: { userId, dateKey: { gte: startKey, lte: dateKey } },
        orderBy: [{ dateKey: "desc" }, { createdAt: "desc" }],
      }),
    ])

    const byDay = new Map<string, number>()
    for (const log of logs) {
      byDay.set(log.dateKey, (byDay.get(log.dateKey) || 0) + log.durationMinutes)
    }

    const dailySeries = Array.from({ length: 14 }, (_, i) => {
      const k = shiftDateKey(dateKey, i - 13)
      return {
        dateKey: k,
        label: k.slice(5),
        hours: Math.round(((byDay.get(k) || 0) / 60) * 10) / 10,
        minutes: byDay.get(k) || 0,
      }
    })

    return NextResponse.json({
      dateKey,
      goalMinutes: profile?.sleepGoalMinutes || 450,
      targetBedtime: profile?.targetBedtime || "22:00",
      currentBedtime: profile?.currentBedtime || "00:00",
      wakeTime: profile?.wakeTime || "05:15",
      todayTotalMinutes: byDay.get(dateKey) || 0,
      logs,
      dailySeries,
    })
  } catch {
    return NextResponse.json({ error: "Failed to load sleep logs" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const data = sleepSchema.parse(body)
    const dateKey = data.dateKey || getBkkDateKey()

    const computedDuration =
      data.durationMinutes ||
      calcSleepDurationMinutes(data.sleepTime || data.bedTime, data.wakeTime) ||
      0

    if (computedDuration <= 0) {
      return NextResponse.json(
        { error: "กรุณาระบุระยะเวลานอน หรือเวลาหลับและเวลาตื่นให้ถูกต้อง" },
        { status: 400 }
      )
    }

    const payload = {
      dateKey,
      isNap: data.isNap,
      bedTime: data.bedTime ? new Date(data.bedTime) : null,
      sleepTime: data.sleepTime ? new Date(data.sleepTime) : null,
      wakeTime: data.wakeTime ? new Date(data.wakeTime) : null,
      durationMinutes: computedDuration,
      quality: data.quality ?? null,
      daytimeSleepiness: data.daytimeSleepiness ?? null,
      note: data.note ?? null,
    }

    if (data.id) {
      const existing = await prisma.sleepLog.findFirst({ where: { id: data.id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.sleepLog.update({ where: { id: data.id }, data: payload })
      return NextResponse.json(updated)
    }

    const created = await prisma.sleepLog.create({ data: { userId, ...payload } })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save sleep log" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const existing = await prisma.sleepLog.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })

    await prisma.sleepLog.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete sleep log" }, { status: 500 })
  }
}
