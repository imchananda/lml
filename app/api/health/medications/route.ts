import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { getBkkDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const medSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  itemType: z.enum(["MEDICATION", "SUPPLEMENT"]).default("MEDICATION"),
  brand: z.string().nullable().optional(),
  dosage: z.number().positive(),
  unit: z.string().trim().min(1),
  activeIngredients: z.string().nullable().optional(),
  scheduleType: z.enum(["SCHEDULED", "PRN"]).default("SCHEDULED"),
  timesJson: z.array(z.string()).nullable().optional(),
  instructions: z.string().nullable().optional(),
  precautionNote: z.string().nullable().optional(),
  prescriber: z.string().nullable().optional(),
  remainingStock: z.number().int().min(0).nullable().optional(),
  status: z.enum(["ACTIVE", "COMPLETED", "PAUSED", "DISCONTINUED"]).default("ACTIVE"),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  labelImageUrl: z.string().nullable().optional(),
})

const medLogSchema = z.object({
  medicationId: z.string().min(1),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scheduledKey: z.string().nullable().optional(),
  status: z.enum(["TAKEN", "SKIPPED"]).default("TAKEN"),
  sideEffect: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const dateKey = new URL(req.url).searchParams.get("date") || getBkkDateKey()

  try {
    const [medications, logs] = await Promise.all([
      prisma.medication.findMany({
        where: { userId },
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      }),
      prisma.medicationLog.findMany({
        where: { userId, dateKey },
        orderBy: { takenAt: "desc" },
      }),
    ])

    const recentLogs = await prisma.medicationLog.findMany({
      where: { userId },
      include: { medication: { select: { name: true, dosage: true, unit: true } } },
      orderBy: { takenAt: "desc" },
      take: 30,
    })

    return NextResponse.json({ dateKey, medications, todayLogs: logs, recentLogs })
  } catch {
    return NextResponse.json({ error: "Failed to load medications" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Log taking/skipping a medication
    if (body?.action === "LOG") {
      const parsed = medLogSchema.parse(body)
      const med = await prisma.medication.findFirst({
        where: { id: parsed.medicationId, userId },
      })
      if (!med) return NextResponse.json({ error: "Medication not found" }, { status: 404 })

      const created = await prisma.medicationLog.create({
        data: {
          userId,
          medicationId: parsed.medicationId,
          dateKey: parsed.dateKey || getBkkDateKey(),
          scheduledKey: parsed.scheduledKey ?? null,
          status: parsed.status,
          sideEffect: parsed.sideEffect ?? null,
          note: parsed.note ?? null,
        },
      })
      return NextResponse.json(created, { status: 201 })
    }

    // Create or update medication plan
    const data = medSchema.parse(body)
    const payload = {
      name: data.name,
      itemType: data.itemType,
      brand: data.brand ?? null,
      dosage: data.dosage,
      unit: data.unit,
      activeIngredients: data.activeIngredients ?? null,
      scheduleType: data.scheduleType,
      timesJson: data.timesJson ?? undefined,
      instructions: data.instructions ?? null,
      precautionNote: data.precautionNote ?? null,
      prescriber: data.prescriber ?? null,
      remainingStock: data.remainingStock ?? null,
      status: data.status,
      startDate: data.startDate ? new Date(data.startDate) : null,
      endDate: data.endDate ? new Date(data.endDate) : null,
      isActive: data.isActive ?? data.status === "ACTIVE",
      labelImageUrl: data.labelImageUrl ?? null,
    }

    if (data.id) {
      const existing = await prisma.medication.findFirst({ where: { id: data.id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.medication.update({ where: { id: data.id }, data: payload })
      return NextResponse.json(updated)
    }

    const created = await prisma.medication.create({ data: { userId, ...payload } })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save medication" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const params = new URL(req.url).searchParams
    const id = params.get("id")
    const kind = params.get("kind") // "log" or "med"
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    if (kind === "log") {
      const existing = await prisma.medicationLog.findFirst({ where: { id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      await prisma.medicationLog.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    const existing = await prisma.medication.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
    await prisma.medication.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 })
  }
}
