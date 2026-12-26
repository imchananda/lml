import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { OS_WORKOUT_PROGRAMS } from "@/lib/health-os-defaults"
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

const exerciseInputSchema = z.object({
  name: z.string().trim().min(1),
  sets: z.number().int().min(1).max(20).nullable().optional(),
  reps: z.string().nullable().optional(),
  durationSec: z.number().int().min(5).max(3600).nullable().optional(),
  restSec: z.number().int().min(0).max(600).nullable().optional(),
  instructions: z.string().nullable().optional(),
})

const updateProgramSchema = z.object({
  action: z.literal("UPDATE_PROGRAM"),
  programId: z.string().min(1),
  name: z.string().trim().min(1),
  description: z.string().nullable().optional(),
  estMinutes: z.number().int().min(1).max(180).optional(),
  exercises: z.array(exerciseInputSchema),
})

export async function PATCH(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Apply recommended A / B / C programs (weight loss + back pain + piriformis relief)
    if (body?.action === "APPLY_RECOMMENDED") {
      await prisma.$transaction(async (tx) => {
        for (const tpl of OS_WORKOUT_PROGRAMS) {
          const existing = await tx.workoutProgram.findFirst({
            where: { userId, code: tpl.code },
          })

          let programId: string
          if (existing) {
            await tx.workoutProgram.update({
              where: { id: existing.id },
              data: {
                name: tpl.name,
                description: tpl.description,
                dayOfWeek: tpl.dayOfWeek,
                rounds: tpl.rounds,
                estMinutes: tpl.estMinutes,
                isActive: true,
              },
            })
            await tx.workoutExercise.deleteMany({ where: { programId: existing.id } })
            programId = existing.id
          } else {
            const created = await tx.workoutProgram.create({
              data: {
                userId,
                code: tpl.code,
                name: tpl.name,
                description: tpl.description,
                dayOfWeek: tpl.dayOfWeek,
                rounds: tpl.rounds,
                estMinutes: tpl.estMinutes,
                isActive: true,
              },
            })
            programId = created.id
          }

          await tx.workoutExercise.createMany({
            data: tpl.exercises.map((ex, idx) => ({
              programId,
              name: ex.name,
              sets: "sets" in ex ? (ex.sets ?? null) : null,
              reps: "reps" in ex ? (ex.reps ?? null) : null,
              durationSec: "durationSec" in ex ? (ex.durationSec ?? null) : null,
              restSec: ex.restSec ?? null,
              instructions: ex.instructions ?? null,
              sortOrder: idx + 1,
            })),
          })
        }
      })

      const programs = await prisma.workoutProgram.findMany({
        where: { userId, isActive: true },
        include: { exercises: { orderBy: { sortOrder: "asc" } } },
        orderBy: { code: "asc" },
      })
      return NextResponse.json({ programs })
    }

    // Update a single program and its exercises
    const parsed = updateProgramSchema.parse(body)
    const existing = await prisma.workoutProgram.findFirst({
      where: { id: parsed.programId, userId },
    })
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบโปรแกรมออกกำลังกาย" }, { status: 404 })
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.workoutProgram.update({
        where: { id: existing.id },
        data: {
          name: parsed.name,
          description: parsed.description ?? null,
          estMinutes: parsed.estMinutes ?? existing.estMinutes,
        },
      })
      await tx.workoutExercise.deleteMany({ where: { programId: existing.id } })
      if (parsed.exercises.length > 0) {
        await tx.workoutExercise.createMany({
          data: parsed.exercises.map((ex, idx) => ({
            programId: existing.id,
            name: ex.name,
            sets: ex.sets ?? null,
            reps: ex.reps ?? null,
            durationSec: ex.durationSec ?? null,
            restSec: ex.restSec ?? null,
            instructions: ex.instructions ?? null,
            sortOrder: idx + 1,
          })),
        })
      }
      return tx.workoutProgram.findUnique({
        where: { id: existing.id },
        include: { exercises: { orderBy: { sortOrder: "asc" } } },
      })
    })

    return NextResponse.json({ program: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    console.error("Update workout program error:", error)
    return NextResponse.json({ error: "Failed to update workout program" }, { status: 500 })
  }
}
