import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"

export const dynamic = "force-dynamic"

function csvEscape(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

/** Private CSV export of health summary for doctor visits (authenticated user only). */
export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const [symptoms, meds, records, waters, sleeps] = await Promise.all([
      prisma.symptomLog.findMany({ where: { userId }, orderBy: { loggedAt: "desc" }, take: 200 }),
      prisma.medicationLog.findMany({
        where: { userId },
        include: { medication: { select: { name: true, dosage: true, unit: true } } },
        orderBy: { takenAt: "desc" },
        take: 200,
      }),
      prisma.medicalRecord.findMany({ where: { userId }, orderBy: { recordedAt: "desc" }, take: 100 }),
      prisma.waterLog.findMany({ where: { userId }, orderBy: { loggedAt: "desc" }, take: 200 }),
      prisma.sleepLog.findMany({ where: { userId }, orderBy: { dateKey: "desc" }, take: 100 }),
    ])

    const rows: string[] = ["\uFEFFsection,date,title,severity_or_value,details"]

    for (const s of symptoms) {
      rows.push(
        ["SYMPTOM", s.dateKey, s.categoryKey, s.severity ?? "", JSON.stringify(s.dataJson || {})]
          .map(csvEscape)
          .join(",")
      )
    }
    for (const m of meds) {
      rows.push(
        [
          "MEDICATION",
          m.dateKey,
          `${m.medication.name} ${m.medication.dosage}${m.medication.unit}`,
          m.status,
          m.sideEffect || m.note || "",
        ]
          .map(csvEscape)
          .join(",")
      )
    }
    for (const r of records) {
      rows.push(
        [
          "MEDICAL_RECORD",
          new Date(r.recordedAt).toISOString().slice(0, 10),
          r.title,
          r.systolic && r.diastolic ? `${r.systolic}/${r.diastolic}` : r.recordType,
          r.note || "",
        ]
          .map(csvEscape)
          .join(",")
      )
    }
    for (const w of waters) {
      rows.push(["WATER", w.dateKey, "ดื่มน้ำ", `${w.amountMl} ml`, w.note || ""].map(csvEscape).join(","))
    }
    for (const sl of sleeps) {
      rows.push(
        ["SLEEP", sl.dateKey, sl.isNap ? "งีบกลางวัน" : "นอนหลัก", `${sl.durationMinutes} min`, sl.note || ""]
          .map(csvEscape)
          .join(",")
      )
    }

    return new NextResponse(rows.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="personal-health-report.csv"',
      },
    })
  } catch {
    return NextResponse.json({ error: "Export failed" }, { status: 500 })
  }
}
