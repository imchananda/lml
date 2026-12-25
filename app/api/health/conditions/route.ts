import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { z } from "zod"

export const dynamic = "force-dynamic"

const conditionSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "กรุณาระบุชื่อภาวะหรือโรค"),
  onsetNote: z.string().nullable().optional(),
  status: z.enum(["MONITORING", "ACTIVE", "RESOLVED"]).default("MONITORING"),
  isConfirmed: z.boolean().default(false),
  notes: z.string().nullable().optional(),
})

export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const items = await prisma.healthCondition.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    })
    return NextResponse.json(items)
  } catch {
    return NextResponse.json({ error: "Failed to load conditions" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const data = conditionSchema.parse(body)

    if (data.id) {
      const existing = await prisma.healthCondition.findFirst({ where: { id: data.id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.healthCondition.update({
        where: { id: data.id },
        data: {
          name: data.name,
          onsetNote: data.onsetNote ?? null,
          status: data.status,
          isConfirmed: data.isConfirmed,
          notes: data.notes ?? null,
        },
      })
      return NextResponse.json(updated)
    }

    const created = await prisma.healthCondition.create({
      data: {
        userId,
        name: data.name,
        onsetNote: data.onsetNote ?? null,
        status: data.status,
        isConfirmed: data.isConfirmed,
        notes: data.notes ?? null,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save condition" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const existing = await prisma.healthCondition.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })

    await prisma.healthCondition.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete condition" }, { status: 500 })
  }
}
