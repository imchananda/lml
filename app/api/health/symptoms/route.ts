import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { getBkkDateKey, shiftDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const logSchema = z.object({
  id: z.string().optional(),
  templateId: z.string().nullable().optional(),
  categoryKey: z.string().min(1),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  loggedAt: z.string().optional(),
  severity: z.number().int().min(0).max(10).nullable().optional(),
  dataJson: z.record(z.string(), z.any()).optional(),
  note: z.string().nullable().optional(),
})

const templateSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().nullable().optional(),
  categoryKey: z.string().trim().optional(),
  fieldsJson: z.array(z.any()).optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const params = new URL(req.url).searchParams
  const categoryKey = params.get("categoryKey") || undefined
  const days = Math.min(365, Math.max(1, Number(params.get("days")) || 30))
  const sinceKey = shiftDateKey(getBkkDateKey(), -days)

  try {
    const [templates, logs] = await Promise.all([
      prisma.symptomTemplate.findMany({
        where: { userId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      prisma.symptomLog.findMany({
        where: {
          userId,
          dateKey: { gte: sinceKey },
          ...(categoryKey ? { categoryKey } : {}),
        },
        include: { template: { select: { name: true, categoryKey: true } } },
        orderBy: [{ dateKey: "desc" }, { loggedAt: "desc" }],
        take: 100,
      }),
    ])

    return NextResponse.json({ templates, logs })
  } catch {
    return NextResponse.json({ error: "Failed to load symptoms" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Create a new configurable symptom category template
    if (body?.action === "TEMPLATE") {
      const t = templateSchema.parse(body)
      const categoryKey =
        t.categoryKey || `CUSTOM_${Date.now()}`
      const created = await prisma.symptomTemplate.create({
        data: {
          userId,
          categoryKey,
          name: t.name,
          description: t.description ?? null,
          fieldsJson: t.fieldsJson ?? [
            { key: "detail", label: "รายละเอียดอาการ", type: "text" },
            { key: "trigger", label: "ปัจจัยที่อาจกระตุ้น", type: "text" },
          ],
          sortOrder: 99,
        },
      })
      return NextResponse.json(created, { status: 201 })
    }

    // Create or update symptom log
    const data = logSchema.parse(body)
    const payload = {
      templateId: data.templateId ?? null,
      categoryKey: data.categoryKey,
      dateKey: data.dateKey || getBkkDateKey(),
      loggedAt: data.loggedAt ? new Date(data.loggedAt) : new Date(),
      severity: data.severity ?? null,
      dataJson: data.dataJson ?? {},
      note: data.note ?? null,
    }

    if (data.id) {
      const existing = await prisma.symptomLog.findFirst({ where: { id: data.id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.symptomLog.update({ where: { id: data.id }, data: payload })
      return NextResponse.json(updated)
    }

    const created = await prisma.symptomLog.create({ data: { userId, ...payload } })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save symptom" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const existing = await prisma.symptomLog.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })

    await prisma.symptomLog.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete symptom log" }, { status: 500 })
  }
}
