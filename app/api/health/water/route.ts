import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { getBkkDateKey, shiftDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const waterSchema = z.object({
  amountMl: z.number().int().min(10).max(5000),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().nullable().optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const params = new URL(req.url).searchParams
  const dateKey = params.get("date") || getBkkDateKey()
  const startKey = shiftDateKey(dateKey, -29)

  try {
    const [profile, todayLogs, rangeLogs] = await Promise.all([
      prisma.healthProfile.findUnique({
        where: { userId },
        select: { waterGoalMl: true, waterLimitMl: true },
      }),
      prisma.waterLog.findMany({
        where: { userId, dateKey },
        orderBy: { loggedAt: "desc" },
      }),
      prisma.waterLog.findMany({
        where: { userId, dateKey: { gte: startKey, lte: dateKey } },
        select: { dateKey: true, amountMl: true },
      }),
    ])

    const byDay = new Map<string, number>()
    for (const log of rangeLogs) {
      byDay.set(log.dateKey, (byDay.get(log.dateKey) || 0) + log.amountMl)
    }

    const dailySeries = Array.from({ length: 30 }, (_, i) => {
      const k = shiftDateKey(startKey, i)
      return {
        dateKey: k,
        label: k.slice(5),
        amountMl: byDay.get(k) || 0,
      }
    })

    const totalTodayMl = todayLogs.reduce((s, l) => s + l.amountMl, 0)
    const goalMl = profile?.waterGoalMl || 2000
    const limitMl = profile?.waterLimitMl ?? null

    return NextResponse.json({
      dateKey,
      totalTodayMl,
      goalMl,
      limitMl,
      logs: todayLogs,
      dailySeries,
    })
  } catch {
    return NextResponse.json({ error: "Failed to load water logs" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const data = waterSchema.parse(body)
    const dateKey = data.dateKey || getBkkDateKey()

    const created = await prisma.waterLog.create({
      data: {
        userId,
        amountMl: data.amountMl,
        dateKey,
        loggedAt: new Date(),
        note: data.note ?? null,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to log water" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const existing = await prisma.waterLog.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })

    await prisma.waterLog.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete water log" }, { status: 500 })
  }
}
