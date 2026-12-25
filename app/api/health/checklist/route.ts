import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { getBkkDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const templateSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1),
  scheduledTime: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  conditionId: z.string().nullable().optional(),
})

const logSchema = z.object({
  templateId: z.string().min(1),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["PENDING", "DONE", "SKIPPED", "NOT_NEEDED"]),
  note: z.string().nullable().optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const dateKey = new URL(req.url).searchParams.get("date") || getBkkDateKey()

  try {
    const [templates, logs] = await Promise.all([
      prisma.healthChecklistTemplate.findMany({
        where: { userId, isActive: true },
        orderBy: [{ scheduledTime: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      prisma.healthChecklistLog.findMany({
        where: { userId, dateKey },
      }),
    ])

    const logMap = new Map(logs.map((l) => [l.templateId, l]))

    const items = templates.map((t) => {
      const log = logMap.get(t.id)
      return {
        ...t,
        dateKey,
        status: log?.status || "PENDING",
        completedAt: log?.completedAt || null,
        logNote: log?.note || null,
      }
    })

    return NextResponse.json({ dateKey, items })
  } catch {
    return NextResponse.json({ error: "Failed to load checklist" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Toggle/log daily status
    if (body?.action === "LOG") {
      const parsed = logSchema.parse(body)
      const tpl = await prisma.healthChecklistTemplate.findFirst({
        where: { id: parsed.templateId, userId },
      })
      if (!tpl) return NextResponse.json({ error: "Template not found" }, { status: 404 })

      const saved = await prisma.healthChecklistLog.upsert({
        where: {
          templateId_dateKey: {
            templateId: parsed.templateId,
            dateKey: parsed.dateKey,
          },
        },
        update: {
          status: parsed.status,
          completedAt: parsed.status === "DONE" ? new Date() : null,
          note: parsed.note ?? null,
        },
        create: {
          userId,
          templateId: parsed.templateId,
          dateKey: parsed.dateKey,
          status: parsed.status,
          completedAt: parsed.status === "DONE" ? new Date() : null,
          note: parsed.note ?? null,
        },
      })
      return NextResponse.json(saved)
    }

    // Create or update checklist template
    const data = templateSchema.parse(body)
    if (data.id) {
      const existing = await prisma.healthChecklistTemplate.findFirst({
        where: { id: data.id, userId },
      })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.healthChecklistTemplate.update({
        where: { id: data.id },
        data: {
          title: data.title,
          scheduledTime: data.scheduledTime ?? null,
          sortOrder: data.sortOrder ?? existing.sortOrder,
          isActive: data.isActive ?? existing.isActive,
          conditionId: data.conditionId ?? existing.conditionId,
        },
      })
      return NextResponse.json(updated)
    }

    const created = await prisma.healthChecklistTemplate.create({
      data: {
        userId,
        title: data.title,
        scheduledTime: data.scheduledTime ?? null,
        sortOrder: data.sortOrder ?? 99,
        isActive: true,
        conditionId: data.conditionId ?? null,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save checklist" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const existing = await prisma.healthChecklistTemplate.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })

    await prisma.healthChecklistTemplate.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 })
  }
}
