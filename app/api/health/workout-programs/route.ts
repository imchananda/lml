import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { z } from "zod"

export const dynamic = "force-dynamic"

const logWorkoutSchema = z.object({
  programId: z.string().nullable().optional(),
  name: z.string().min(1),
  workoutType: z.enum(["CARDIO", "STRENGTH", "FLEXIBILITY", "SPORTS", "OTHER"]).default("STRENGTH"),
  durationMinutes: z.number().int().min(1).max(300),
  caloriesBurned: z.number().int().min(0).nullable().optional(),
  painBefore: z.number().int().min(0).max(10).nullable().optional(),
  painAfter: z.number().int().min(0).max(10).nullable().optional(),
  effortLevel: z.number().int().min(1).max(5).nullable().optional(),
  recoveryStatus: z.enum(["GOOD", "TIRED", "SKIPPED"]).nullable().optional(),
  note: z.string().nullable().optional(),
})

export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const [programs, recentLogs] = await Promise.all([
      prisma.workoutProgram.findMany({
        where: { userId, isActive: true },
        include: { exercises: { orderBy: { sortOrder: "asc" } } },
        orderBy: { code: "asc" },
      }),
      prisma.workoutLog.findMany({
        where: { userId },
        orderBy: { date: "desc" },
        take: 14,
      }),
    ])
    return NextResponse.json({ programs, recentLogs })
  } catch {
    return NextResponse.json({ error: "Failed to load workout programs" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const data = logWorkoutSchema.parse(body)

    const log = await prisma.workoutLog.create({
      data: {
        userId,
        date: new Date(),
        workoutType: data.workoutType,
        name: data.name,
        durationMinutes: data.durationMinutes,
        caloriesBurned: data.caloriesBurned ?? null,
        programId: data.programId ?? null,
        painBefore: data.painBefore ?? null,
        painAfter: data.painAfter ?? null,
        effortLevel: data.effortLevel ?? null,
        recoveryStatus: data.recoveryStatus ?? "GOOD",
        note: data.note ?? null,
      },
    })

    return NextResponse.json(log, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to log workout session" }, { status: 500 })
  }
}
