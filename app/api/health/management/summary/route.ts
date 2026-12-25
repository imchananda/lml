import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import {
  calcMealToBedMinutes,
  diffDateKeys,
  getBkkDateKey,
  MEDICAL_DISCLAIMER,
  shiftDateKey,
} from "@/lib/health-management"

export const dynamic = "force-dynamic"

type AlertItem = {
  key: string
  severity: "emergency" | "warning" | "info"
  title: string
  detail: string
}

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const rangeParam = Number(new URL(req.url).searchParams.get("days"))
  const days = rangeParam === 30 || rangeParam === 90 ? rangeParam : 7
  const todayKey = getBkkDateKey()
  const startKey = shiftDateKey(todayKey, -(days - 1))
  const start90Key = shiftDateKey(todayKey, -89)

  try {
    const [
      profile,
      conditions,
      checklistTemplates,
      checklistLogsToday,
      checklistLogsRange,
      waterLogs90,
      sleepLogs90,
      medications,
      medLogsToday,
      symptomLogs90,
      appointments,
      bodyMetrics90,
      workouts90,
      alertRules,
    ] = await Promise.all([
      prisma.healthProfile.findUnique({ where: { userId } }),
      prisma.healthCondition.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      prisma.healthChecklistTemplate.findMany({ where: { userId, isActive: true } }),
      prisma.healthChecklistLog.findMany({ where: { userId, dateKey: todayKey } }),
      prisma.healthChecklistLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: todayKey } } }),
      prisma.waterLog.findMany({ where: { userId, dateKey: { gte: start90Key, lte: todayKey } } }),
      prisma.sleepLog.findMany({ where: { userId, dateKey: { gte: start90Key, lte: todayKey } } }),
      prisma.medication.findMany({ where: { userId, isActive: true } }),
      prisma.medicationLog.findMany({ where: { userId, dateKey: todayKey } }),
      prisma.symptomLog.findMany({
        where: { userId, dateKey: { gte: start90Key, lte: todayKey } },
        orderBy: [{ dateKey: "desc" }, { loggedAt: "desc" }],
      }),
      prisma.medicalAppointment.findMany({
        where: { userId, status: "UPCOMING", appointmentAt: { gte: new Date() } },
        orderBy: { appointmentAt: "asc" },
        take: 3,
      }),
      prisma.bodyMetric.findMany({
        where: { userId },
        orderBy: { date: "asc" },
        take: 90,
      }),
      prisma.workoutLog.findMany({
        where: { userId },
        orderBy: { date: "desc" },
        take: 90,
      }),
      prisma.healthAlertRule.findMany({ where: { userId } }),
    ])

    const waterGoalMl = profile?.waterGoalMl || 2000
    const sleepGoalMinutes = profile?.sleepGoalMinutes || 450

    // Aggregate water by day
    const waterByDay = new Map<string, number>()
    for (const w of waterLogs90) {
      waterByDay.set(w.dateKey, (waterByDay.get(w.dateKey) || 0) + w.amountMl)
    }
    const todayWaterMl = waterByDay.get(todayKey) || 0

    // Aggregate sleep by day
    const sleepByDay = new Map<string, number>()
    for (const s of sleepLogs90) {
      sleepByDay.set(s.dateKey, (sleepByDay.get(s.dateKey) || 0) + s.durationMinutes)
    }
    const todaySleepMin = sleepByDay.get(todayKey) || 0
    const latestSleepLog = sleepLogs90[sleepLogs90.length - 1] || null

    // Checklist progress today
    const checklistDoneToday = checklistLogsToday.filter((l) => l.status === "DONE").length
    const checklistTotalToday = checklistTemplates.length

    // Medication status today
    const takenMedIds = new Set(medLogsToday.filter((l) => l.status === "TAKEN").map((l) => l.medicationId))
    const scheduledMeds = medications.filter((m) => m.scheduleType === "SCHEDULED")
    const scheduledTakenCount = scheduledMeds.filter((m) => takenMedIds.has(m.id)).length

    // Last bowel movement
    const bmLogs = symptomLogs90.filter((s) => {
      if (s.categoryKey !== "BOWEL_HEMORRHOID") return false
      const d = (s.dataJson || {}) as Record<string, unknown>
      return d.hadBowelMovement !== false
    })
    const lastBm = bmLogs[0] || null
    const daysSinceLastBm = lastBm ? Math.max(0, diffDateKeys(todayKey, lastBm.dateKey)) : null

    // Build trend series for requested range (7 / 30 / 90)
    const trends = Array.from({ length: days }, (_, i) => {
      const k = shiftDateKey(startKey, i)
      const daySymptoms = symptomLogs90.filter((s) => s.dateKey === k)
      const maxSeverity = daySymptoms.reduce((m, s) => Math.max(m, s.severity ?? 0), 0)
      return {
        dateKey: k,
        label: k.slice(5),
        waterMl: waterByDay.get(k) || 0,
        sleepHours: Math.round(((sleepByDay.get(k) || 0) / 60) * 10) / 10,
        symptomSeverity: maxSeverity,
        symptomCount: daySymptoms.length,
      }
    })

    // Rule helper
    const ruleMap = new Map(alertRules.map((r) => [r.ruleKey, r]))
    const isRuleOn = (key: string) => ruleMap.get(key)?.isEnabled ?? true

    // Build Health Alerts (including Red-Flag Hospital Warnings)
    const alerts: AlertItem[] = []
    const last7Key = shiftDateKey(todayKey, -6)
    const recentSymptoms7 = symptomLogs90.filter((s) => s.dateKey >= last7Key)

    // Red-Flag 1: Heavy bleeding
    const heavyBleeding = recentSymptoms7.find((s) => {
      const d = (s.dataJson || {}) as Record<string, unknown>
      return d.bleeding === "ออกมาก"
    })
    if (heavyBleeding) {
      alerts.push({
        key: "RED_BLEEDING",
        severity: "emergency",
        title: "สัญญาณเตือน: มีเลือดออกมาก",
        detail: "หากมีเลือดออกมากหรือหน้ามืด เวียนศีรษะ ควรไปโรงพยาบาลทันที",
      })
    }

    // Red-Flag 2: Dysphagia (trouble swallowing)
    const dysphagia = recentSymptoms7.find((s) => {
      const d = (s.dataJson || {}) as Record<string, unknown>
      return s.categoryKey === "GERD_THROAT" && d.dysphagia === true
    })
    if (dysphagia) {
      alerts.push({
        key: "RED_DYSPHAGIA",
        severity: "emergency",
        title: "สัญญาณเตือน: มีอาการกลืนลำบากหรือกลืนเจ็บ",
        detail: "แนะนำให้เข้าพบแพทย์เพื่อตรวจประเมินเพิ่มเติม",
      })
    }

    // Red-Flag 3: New weakness / saddle numbness / incontinence
    const neuroRedFlag = recentSymptoms7.find((s) => {
      const d = (s.dataJson || {}) as Record<string, unknown>
      return (
        s.categoryKey === "BACK_HIP" &&
        (d.saddleNumbnessOrIncontinence === true || d.weakness === true)
      )
    })
    if (neuroRedFlag) {
      alerts.push({
        key: "RED_NEURO",
        severity: "emergency",
        title: "สัญญาณเตือนทางระบบประสาท (หลัง/สะโพก)",
        detail: "หากมีขาอ่อนแรงใหม่ ชาหว่างขา หรือควบคุมการขับถ่ายไม่ได้ ควรไปโรงพยาบาลทันที",
      })
    }

    // Repeated bleeding
    const bleedCount7 = recentSymptoms7.filter((s) => {
      const d = (s.dataJson || {}) as Record<string, unknown>
      return d.bleeding === "หยดเล็กน้อย" || d.bleeding === "ติดกระดาษ" || d.bleeding === "ออกมาก"
    }).length
    if (isRuleOn("BLEEDING_REPEAT") && bleedCount7 >= 2) {
      alerts.push({
        key: "BLEEDING_REPEAT",
        severity: "warning",
        title: `พบเลือดออกทางทวารซ้ำ ${bleedCount7} ครั้งใน 7 วัน`,
        detail: "แนะนำให้บันทึกข้อมูลและนัดแพทย์เพื่อตรวจติดตาม",
      })
    }

    // Constipation >= 3 days
    if (isRuleOn("CONSTIPATION_DAYS") && daysSinceLastBm !== null && daysSinceLastBm >= 3) {
      alerts.push({
        key: "CONSTIPATION_DAYS",
        severity: "warning",
        title: `ไม่ได้ขับถ่ายมา ${daysSinceLastBm} วันแล้ว`,
        detail: "หากเริ่มใช้ยาระบายแล้วยังไม่ถ่าย 2–3 วัน กรุณาติดต่อแพทย์หรือเภสัชกร",
      })
    }

    // Meal before bed < 3 hours
    const latestGerd = symptomLogs90.find((s) => s.categoryKey === "GERD_THROAT")
    if (isRuleOn("MEAL_BEFORE_BED") && latestGerd) {
      const d = (latestGerd.dataJson || {}) as Record<string, unknown>
      const gap = calcMealToBedMinutes(
        typeof d.lastMealTime === "string" ? d.lastMealTime : null,
        typeof d.bedTime === "string" ? d.bedTime : null
      )
      if (gap !== null && gap < 180) {
        alerts.push({
          key: "MEAL_BEFORE_BED",
          severity: "warning",
          title: `เว้นอาหารก่อนนอนเพียง ${Math.round((gap / 60) * 10) / 10} ชม.`,
          detail: "แนะนำเว้นอาหารอย่างน้อย 3 ชั่วโมงก่อนนอนเพื่อลดโอกาสกระตุ้นอาการ",
        })
      }
    }

    // Water below goal
    if (isRuleOn("WATER_LOW") && todayWaterMl < waterGoalMl) {
      alerts.push({
        key: "WATER_LOW",
        severity: "info",
        title: `ดื่มน้ำวันนี้ยังขาดอีก ${(waterGoalMl - todayWaterMl).toLocaleString()} ml`,
        detail: `ดื่มแล้ว ${todayWaterMl.toLocaleString()} / ${waterGoalMl.toLocaleString()} ml`,
      })
    }

    // Sleep < 7 hours
    if (isRuleOn("SLEEP_LOW") && todaySleepMin > 0 && todaySleepMin < 420) {
      alerts.push({
        key: "SLEEP_LOW",
        severity: "info",
        title: `นอนน้อยกว่า 7 ชั่วโมง (${(todaySleepMin / 60).toFixed(1)} ชม.)`,
        detail: "เป้าหมายแนะนำคือ 7–8 ชั่วโมงต่อวัน",
      })
    }

    // Sitting > 60 min
    const longSitting = recentSymptoms7.find((s) => {
      const d = (s.dataJson || {}) as Record<string, unknown>
      return s.categoryKey === "BACK_HIP" && Number(d.sittingMinutes || 0) > 60
    })
    if (isRuleOn("SITTING_LONG") && longSitting) {
      alerts.push({
        key: "SITTING_LONG",
        severity: "info",
        title: "พบการนั่งต่อเนื่องเกิน 60 นาที",
        detail: "ลองลุกยืดเหยียดหรือเปลี่ยนอิริยาบถทุก 30–60 นาที",
      })
    }

    // Upcoming appointment within 7 days
    const nextAppointment = appointments[0] || null
    if (isRuleOn("APPOINTMENT_SOON") && nextAppointment) {
      const apptKey = getBkkDateKey(new Date(nextAppointment.appointmentAt))
      const daysUntil = diffDateKeys(apptKey, todayKey)
      if (daysUntil >= 0 && daysUntil <= 7) {
        alerts.push({
          key: "APPOINTMENT_SOON",
          severity: "info",
          title: `ใกล้นัดแพทย์: ${nextAppointment.title} (อีก ${daysUntil} วัน)`,
          detail: nextAppointment.facility || "เตรียมรายงานสรุปอาการก่อนเข้าพบแพทย์",
        })
      }
    }

    // Correlation Analytics (observational only, not causal)
    const waterOnBmDays: number[] = []
    const waterOnOtherDays: number[] = []
    const bmDaySet = new Set(bmLogs.map((l) => l.dateKey))
    for (let i = 0; i < days; i++) {
      const k = shiftDateKey(startKey, i)
      const w = waterByDay.get(k)
      if (!w) continue
      if (bmDaySet.has(k)) waterOnBmDays.push(w)
      else waterOnOtherDays.push(w)
    }

    const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null)
    const checklistDoneRange = checklistLogsRange.filter((l) => l.status === "DONE").length
    const checklistPossibleRange = checklistTemplates.length * days
    const checklistConsistencyPct =
      checklistPossibleRange > 0 ? Math.min(100, Math.round((checklistDoneRange / checklistPossibleRange) * 100)) : 0

    const analytics = {
      waterAvgMl: avg(Array.from(waterByDay.values()).filter((v) => v > 0)),
      waterAvgOnBmDays: avg(waterOnBmDays),
      waterAvgOnNoBmDays: avg(waterOnOtherDays),
      sleepAvgHours: (() => {
        const vals = Array.from(sleepByDay.values()).filter((v) => v > 0)
        return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length / 60) * 10) / 10 : null
      })(),
      bmCountInRange: bmLogs.filter((b) => b.dateKey >= startKey).length,
      hemorrhoidFlareCount: symptomLogs90.filter((s) => {
        if (s.dateKey < startKey || s.categoryKey !== "BOWEL_HEMORRHOID") return false
        const d = (s.dataJson || {}) as Record<string, unknown>
        return d.bleeding && d.bleeding !== "ไม่มี"
      }).length,
      gerdCountInRange: symptomLogs90.filter((s) => s.dateKey >= startKey && s.categoryKey === "GERD_THROAT").length,
      backPainCountInRange: symptomLogs90.filter((s) => s.dateKey >= startKey && s.categoryKey === "BACK_HIP").length,
      checklistConsistencyPct,
      workoutCountInRange: workouts90.length,
      latestWeightKg: bodyMetrics90[bodyMetrics90.length - 1]?.weightKg ?? null,
    }

    return NextResponse.json({
      disclaimer: MEDICAL_DISCLAIMER,
      todayKey,
      days,
      hasSetup:
        conditions.length > 0 || checklistTemplates.length > 0 || medications.length > 0,
      profile,
      conditions,
      overview: {
        waterMl: todayWaterMl,
        waterGoalMl,
        sleepMinutes: todaySleepMin,
        sleepGoalMinutes,
        latestSleepMinutes: latestSleepLog?.durationMinutes ?? null,
        lastBmDateKey: lastBm?.dateKey ?? null,
        daysSinceLastBm,
        checklistDone: checklistDoneToday,
        checklistTotal: checklistTotalToday,
        scheduledMedsTaken: scheduledTakenCount,
        scheduledMedsTotal: scheduledMeds.length,
        latestSymptom: symptomLogs90[0] ?? null,
        nextAppointment,
      },
      trends,
      alerts,
      analytics,
    })
  } catch (error) {
    console.error("Health management summary error:", error)
    return NextResponse.json({ error: "Failed to load health management summary" }, { status: 500 })
  }
}
