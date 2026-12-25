import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { z } from "zod"

export const dynamic = "force-dynamic"

const recordSchema = z.object({
  id: z.string().optional(),
  recordType: z.enum(["VISIT", "LAB", "BLOOD_PRESSURE", "HISTORY", "TREATMENT"]).default("VISIT"),
  title: z.string().trim().min(1),
  recordedAt: z.string().optional(),
  facility: z.string().nullable().optional(),
  doctor: z.string().nullable().optional(),
  systolic: z.number().int().min(40).max(300).nullable().optional(),
  diastolic: z.number().int().min(20).max(200).nullable().optional(),
  pulse: z.number().int().min(20).max(250).nullable().optional(),
  labValuesJson: z.array(z.any()).nullable().optional(),
  attachmentUrl: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
})

const appointmentSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1),
  appointmentAt: z.string().min(1),
  facility: z.string().nullable().optional(),
  doctor: z.string().nullable().optional(),
  purpose: z.string().nullable().optional(),
  status: z.enum(["UPCOMING", "COMPLETED", "CANCELLED"]).default("UPCOMING"),
  note: z.string().nullable().optional(),
})

export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const [records, appointments] = await Promise.all([
      prisma.medicalRecord.findMany({
        where: { userId },
        orderBy: { recordedAt: "desc" },
      }),
      prisma.medicalAppointment.findMany({
        where: { userId },
        orderBy: { appointmentAt: "asc" },
      }),
    ])
    return NextResponse.json({ records, appointments })
  } catch {
    return NextResponse.json({ error: "Failed to load medical records" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Appointment create/update
    if (body?.kind === "APPOINTMENT") {
      const data = appointmentSchema.parse(body)
      const payload = {
        title: data.title,
        appointmentAt: new Date(data.appointmentAt),
        facility: data.facility ?? null,
        doctor: data.doctor ?? null,
        purpose: data.purpose ?? null,
        status: data.status,
        note: data.note ?? null,
      }
      if (data.id) {
        const existing = await prisma.medicalAppointment.findFirst({ where: { id: data.id, userId } })
        if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
        const updated = await prisma.medicalAppointment.update({ where: { id: data.id }, data: payload })
        return NextResponse.json(updated)
      }
      const created = await prisma.medicalAppointment.create({ data: { userId, ...payload } })
      return NextResponse.json(created, { status: 201 })
    }

    // Medical record create/update
    const data = recordSchema.parse(body)
    const payload = {
      recordType: data.recordType,
      title: data.title,
      recordedAt: data.recordedAt ? new Date(data.recordedAt) : new Date(),
      facility: data.facility ?? null,
      doctor: data.doctor ?? null,
      systolic: data.systolic ?? null,
      diastolic: data.diastolic ?? null,
      pulse: data.pulse ?? null,
      labValuesJson: data.labValuesJson ?? undefined,
      attachmentUrl: data.attachmentUrl ?? null,
      note: data.note ?? null,
    }
    if (data.id) {
      const existing = await prisma.medicalRecord.findFirst({ where: { id: data.id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.medicalRecord.update({ where: { id: data.id }, data: payload })
      return NextResponse.json(updated)
    }
    const created = await prisma.medicalRecord.create({ data: { userId, ...payload } })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save record" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const params = new URL(req.url).searchParams
    const id = params.get("id")
    const kind = params.get("kind")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    if (kind === "APPOINTMENT") {
      const existing = await prisma.medicalAppointment.findFirst({ where: { id, userId } })
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
      await prisma.medicalAppointment.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    const existing = await prisma.medicalRecord.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
    await prisma.medicalRecord.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 })
  }
}
