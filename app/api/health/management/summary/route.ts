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

const ALLOWED_RANGES = new Set([7, 14, 30, 90, 180, 365])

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
  const days = ALLOWED_RANGES.has(rangeParam) ? rangeParam : 7
  const todayKey = getBkkDateKey()
  const startKey = shiftDateKey(todayKey, -(days - 1))
  const startHistoryKey = shiftDateKey(todayKey, -(Math.max(days, 90) - 1))

  try {
    const [
      profile,
      conditions,
      checklistTemplates,
      checklistLogsToday,
      checklistLogsRange,
      waterLogs,
      sleepLogs,
      medications,
      medLogsToday,
      symptomLogs,
      appointments,
      bodyMetrics,
      workouts,
      alertRules,
    ] = await Promise.all([
      prisma.healthProfile.findUnique({ where: { userId } }),
      prisma.healthCondition.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      prisma.healthChecklistTemplate.findMany({
        where: { userId, isActive: true },
        orderBy: [{ scheduledTime: "asc" }, { sortOrder: "asc" }],
      }),
      prisma.healthChecklistLog.findMany({ where: { userId, dateKey: todayKey } }),
      prisma.healthChecklistLog.findMany({ where: { userId, dateKey: { gte: startKey, lte: todayKey } } }),
      prisma.waterLog.findMany({ where: { userId, dateKey: { gte: startHistoryKey, lte: todayKey } } }),
      prisma.sleepLog.findMany({ where: { userId, dateKey: { gte: startHistoryKey, lte: todayKey } } }),
      prisma.medication.findMany({ where: { userId, isActive: true } }),
      prisma.medicationLog.findMany({ where: { userId, dateKey: todayKey } }),
      prisma.symptomLog.findMany({
        where: { userId, dateKey: { gte: startHistoryKey, lte: todayKey } },
        orderBy: [{ dateKey: "desc" }, { loggedAt: "desc" }],
      }),
      prisma.medicalAppointment.findMany({
        where: { userId, status: "UPCOMING", appointmentAt: { gte: new Date() } },
        orderBy: { appointmentAt: "asc" },
        take: 3,
      }),
      prisma.bodyMetric.findMany({ where: { userId }, orderBy: { date: "asc" }, take: 365 }),
      prisma.workoutLog.findMany({ where: { userId }, orderBy: { date: "desc" }, take: 365 }),
      prisma.healthAlertRule.findMany({ where: { userId } }),
    ])

    const waterGoalMl = profile?.waterGoalMl || 2000
    const sleepGoalMinutes = profile?.sleepGoalMinutes || 450

    const waterByDay = new Map<string, number>()
    for (const w of waterLogs) {
      waterByDay.set(w.dateKey, (waterByDay.get(w.dateKey) || 0) + w.amountMl)
    }
    const todayWaterMl = waterByDay.get(todayKey) || 0

    const sleepByDay = new Map<string, number>()
    for (const s of sleepLogs) {
      sleepByDay.set(s.dateKey, (sleepByDay.get(s.dateKey) || 0) + s.durationMinutes)
    }
    const todaySleepMin = sleepByDay.get(todayKey) || 0
    const latestSleepLog = sleepLogs[sleepLogs.length - 1] || null

    // Exclude NOT_APPLICABLE from denominator per spec
    const todayLogMap = new Map(checklistLogsToday.map((l) => [l.templateId, l]))
    const checklistDoneToday = checklistLogsToday.filter((l) => l.status === "DONE").length
    const checklistNotAppToday = checklistLogsToday.filter((l) => l.status === "NOT_APPLICABLE" || l.status === "NOT_NEEDED").length
    const checklistTotalToday = Math.max(0, checklistTemplates.length - checklistNotAppToday)

    // Determine Next Task from Timeline
    const nextTask =
      checklistTemplates
        .map((t) => ({ ...t, status: todayLogMap.get(t.id)?.status || "PENDING" }))
        .find((t) => t.status === "PENDING") || null

    // Medication status today
    const takenMedIds = new Set(medLogsToday.filter((l) => l.status === "TAKEN").map((l) => l.medicationId))
    const scheduledMeds = medications.filter((m) => m.scheduleType === "SCHEDULED")
    const scheduledTakenCount = scheduledMeds.filter((m) => takenMedIds.has(m.id)).length

    // Last bowel movement
    const bmLogs = symptomLogs.filter((s) => {
      if (s.categoryKey !== "BOWEL_HEMORRHOID") return false
      const d = (s.dataJson || {}) as Record<string, unknown>
      return d.hadBowelMovement !== false
    })
    const lastBm = bmLogs[0] || null
    const daysSinceLastBm = lastBm ? Math.max(0, diffDateKeys(todayKey, lastBm.dateKey)) : null

    // Trends series (downsample label cleanly when > 90)
    const trends = Array.from({ length: days }, (_, i) => {
      const k = shiftDateKey(startKey, i)
      const daySyms = symptomLogs.filter((s) => s.dateKey === k)
      return {
        dateKey: k,
        label: k.slice(5),
        waterMl: waterByDay.get(k) || 0,
        sleepHours: Math.round(((sleepByDay.get(k) || 0) / 60) * 10) / 10,
        symptomSeverity: daySyms.reduce((m, s) => Math.max(m, s.severity ?? 0), 0),
        symptomCount: daySyms.length,
      }
    })

    // Alerts
    const ruleMap = new Map(alertRules.map((r) => [r.ruleKey, r]))
    const isRuleOn = (key: string) => ruleMap.get(key)?.isEnabled ?? true
    const alerts: AlertItem[] = []
    const last7Key = shiftDateKey(todayKey, -6)
    const recentSymptoms7 = symptomLogs.filter((s) => s.dateKey >= last7Key)

    if (recentSymptoms7.some((s) => ((s.dataJson || {}) as Record<string, unknown>).bleeding === "ออกมาก")) {
      alerts.push({
        key: "RED_BLEEDING",
        severity: "emergency",
        title: "สัญญาณเตือน: มีเลือดออกมาก",
        detail: "หากมีเลือดออกมากหรือหน้ามืด เวียนศีรษะ ควรไปโรงพยาบาลทันที",
      })
    }
    if (recentSymptoms7.some((s) => s.categoryKey === "GERD_THROAT" && ((s.dataJson || {}) as Record<string, unknown>).dysphagia === true)) {
      alerts.push({
        key: "RED_DYSPHAGIA",
        severity: "emergency",
        title: "สัญญาณเตือน: มีอาการกลืนลำบากหรือกลืนเจ็บ",
        detail: "แนะนำให้เข้าพบแพทย์เพื่อตรวจประเมินเพิ่มเติม",
      })
    }
    if (recentSymptoms7.some((s) => s.categoryKey === "BACK_HIP" && (((s.dataJson || {}) as Record<string, unknown>).saddleNumbnessOrIncontinence === true || ((s.dataJson || {}) as Record<string, unknown>).weakness === true))) {
      alerts.push({
        key: "RED_NEURO",
        severity: "emergency",
        title: "สัญญาณเตือนทางระบบประสาท (หลัง/สะโพก)",
        detail: "หากมีขาอ่อนแรงใหม่ ชาหว่างขา หรือควบคุมปัสสาวะอุจจาระไม่ได้ ควรไปโรงพยาบาลทันที",
      })
    }

    const bleedCount7 = recentSymptoms7.filter((s) => {
      const b = ((s.dataJson || {}) as Record<string, unknown>).bleeding
      return b === "หยดเล็กน้อย" || b === "ติดกระดาษ" || b === "ออกมาก"
    }).length
    if (isRuleOn("BLEEDING_REPEAT") && bleedCount7 >= 2) {
      alerts.push({
        key: "BLEEDING_REPEAT",
        severity: "warning",
        title: `พบเลือดออกทางทวารซ้ำ ${bleedCount7} ครั้งใน 7 วัน`,
        detail: "แนะนำให้บันทึกข้อมูลและนัดแพทย์เพื่อตรวจติดตาม",
      })
    }
    if (isRuleOn("CONSTIPATION_DAYS") && daysSinceLastBm !== null && daysSinceLastBm >= 3) {
      alerts.push({
        key: "CONSTIPATION_DAYS",
        severity: "warning",
        title: `ไม่ได้ขับถ่ายมา ${daysSinceLastBm} วันแล้ว`,
        detail: "หากเริ่มใช้ยาระบายแล้วยังไม่ถ่าย 2–3 วัน กรุณาติดต่อแพทย์หรือเภสัชกร",
      })
    }
    const latestGerd = symptomLogs.find((s) => s.categoryKey === "GERD_THROAT")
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
          title: `เว้นอาหารก่อนนอนเพียง ${(gap / 60).toFixed(1)} ชม.`,
          detail: "แนะนำเว้นอาหารอย่างน้อย 3 ชั่วโมงก่อนนอนเพื่อลดโอกาสกระตุ้นอาการ",
        })
      }
    }
    if (isRuleOn("WATER_LOW") && todayWaterMl < waterGoalMl) {
      alerts.push({
        key: "WATER_LOW",
        severity: "info",
        title: `ดื่มน้ำวันนี้ยังขาดอีก ${(waterGoalMl - todayWaterMl).toLocaleString()} ml`,
        detail: `ดื่มแล้ว ${todayWaterMl.toLocaleString()} / ${waterGoalMl.toLocaleString()} ml`,
      })
    }
    if (isRuleOn("SLEEP_LOW") && todaySleepMin > 0 && todaySleepMin < 420) {
      alerts.push({
        key: "SLEEP_LOW",
        severity: "info",
        title: `นอนน้อยกว่า 7 ชั่วโมง (${(todaySleepMin / 60).toFixed(1)} ชม.)`,
        detail: "เป้าหมายแนะนำคือ 7–8 ชั่วโมงต่อวัน",
      })
    }
    const nextAppointment = appointments[0] || null
    if (isRuleOn("APPOINTMENT_SOON") && nextAppointment) {
      const daysUntil = diffDateKeys(getBkkDateKey(new Date(nextAppointment.appointmentAt)), todayKey)
      if (daysUntil >= 0 && daysUntil <= 7) {
        alerts.push({
          key: "APPOINTMENT_SOON",
          severity: "info",
          title: `ใกล้นัดแพทย์: ${nextAppointment.title} (อีก ${daysUntil} วัน)`,
          detail: nextAppointment.facility || "เตรียมรายงานสรุปอาการก่อนเข้าพบแพทย์",
        })
      }
    }

    // Correlation Analysis with explicit sample sizes (n) & Insufficient Data
    const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null)
    const waterOnBmDays: number[] = []
    const waterOnOtherDays: number[] = []
    const bmSet = new Set(bmLogs.map((l) => l.dateKey))
    for (let i = 0; i < days; i++) {
      const k = shiftDateKey(startKey, i)
      const w = waterByDay.get(k)
      if (!w) continue
      if (bmSet.has(k)) waterOnBmDays.push(w)
      else waterOnOtherDays.push(w)
    }

    const notAppRange = checklistLogsRange.filter((l) => l.status === "NOT_APPLICABLE" || l.status === "NOT_NEEDED").length
    const doneRange = checklistLogsRange.filter((l) => l.status === "DONE").length
    const denomRange = Math.max(0, checklistTemplates.length * days - notAppRange)
    const checklistConsistencyPct = denomRange > 0 ? Math.min(100, Math.round((doneRange / denomRange) * 100)) : 0

    const sleepVals = Array.from(sleepByDay.values()).filter((v) => v > 0)
    const waterVals = Array.from(waterByDay.values()).filter((v) => v > 0)

    const correlations = [
      {
        key: "WATER_VS_BM",
        label: "น้ำดื่มกับวันขับถ่าย",
        sampleCount: waterOnBmDays.length + waterOnOtherDays.length,
        status: waterOnBmDays.length + waterOnOtherDays.length >= 5 ? "OK" : "INSUFFICIENT_DATA",
        summary:
          waterOnBmDays.length + waterOnOtherDays.length >= 5
            ? `วันที่ถ่ายเฉลี่ย ${avg(waterOnBmDays) ?? "-"} ml · วันไม่ถ่ายเฉลี่ย ${avg(waterOnOtherDays) ?? "-"} ml`
            : "ข้อมูลยังไม่เพียงพอ (ต้องมีอย่างน้อย 5 วัน)",
      },
      {
        key: "SLEEP_VS_WEIGHT",
        label: "การนอนกับน้ำหนัก",
        sampleCount: Math.min(sleepVals.length, bodyMetrics.length),
        status: Math.min(sleepVals.length, bodyMetrics.length) >= 5 ? "OK" : "INSUFFICIENT_DATA",
        summary:
          Math.min(sleepVals.length, bodyMetrics.length) >= 5
            ? `เฉลี่ยนอน ${(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length / 60).toFixed(1)} ชม. · น้ำหนักล่าสุด ${bodyMetrics[bodyMetrics.length - 1]?.weightKg ?? "-"} กก.`
            : "ข้อมูลยังไม่เพียงพอ (ต้องมีบันทึกนอนและน้ำหนักอย่างน้อย 5 วัน)",
      },
      {
        key: "MEAL_VS_GERD",
        label: "เวลาอาหารกับกรดไหลย้อน",
        sampleCount: symptomLogs.filter((s) => s.categoryKey === "GERD_THROAT").length,
        status: symptomLogs.filter((s) => s.categoryKey === "GERD_THROAT").length >= 5 ? "OK" : "INSUFFICIENT_DATA",
        summary:
          symptomLogs.filter((s) => s.categoryKey === "GERD_THROAT").length >= 5
            ? `บันทึกกรดไหลย้อน ${symptomLogs.filter((s) => s.categoryKey === "GERD_THROAT").length} ครั้งในช่วงนี้`
            : "ข้อมูลยังไม่เพียงพอ (ต้องมีอย่างน้อย 5 ครั้ง)",
      },
      {
        key: "WORKOUT_VS_PAIN",
        label: "ออกกำลังกายกับอาการปวด",
        sampleCount: workouts.length,
        status: workouts.length >= 5 ? "OK" : "INSUFFICIENT_DATA",
        summary:
          workouts.length >= 5
            ? `บันทึกออกกำลังกาย ${workouts.length} ครั้ง`
            : "ข้อมูลยังไม่เพียงพอ (ต้องมีอย่างน้อย 5 ครั้ง)",
      },
    ]

    return NextResponse.json({
      disclaimer: MEDICAL_DISCLAIMER,
      todayKey,
      days,
      hasSetup: conditions.length > 0 || checklistTemplates.length > 0 || medications.length > 0,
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
        nextTask,
        latestSymptom: symptomLogs[0] ?? null,
        nextAppointment,
      },
      trends,
      alerts,
      analytics: {
        waterAvgMl: avg(waterVals),
        waterAvgOnBmDays: avg(waterOnBmDays),
        waterAvgOnNoBmDays: avg(waterOnOtherDays),
        sleepAvgHours: sleepVals.length
          ? Math.round((sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length / 60) * 10) / 10
          : null,
        bmCountInRange: bmLogs.filter((b) => b.dateKey >= startKey).length,
        hemorrhoidFlareCount: symptomLogs.filter((s) => {
          if (s.dateKey < startKey || s.categoryKey !== "BOWEL_HEMORRHOID") return false
          const d = (s.dataJson || {}) as Record<string, unknown>
          return d.bleeding && d.bleeding !== "ไม่มี"
        }).length,
        gerdCountInRange: symptomLogs.filter((s) => s.dateKey >= startKey && s.categoryKey === "GERD_THROAT").length,
        backPainCountInRange: symptomLogs.filter((s) => s.dateKey >= startKey && s.categoryKey === "BACK_HIP").length,
        checklistConsistencyPct,
        workoutCountInRange: workouts.length,
        latestWeightKg: bodyMetrics[bodyMetrics.length - 1]?.weightKg ?? null,
        correlations,
      },
    })
  } catch (error) {
    console.error("Health management summary error:", error)
    return NextResponse.json({ error: "Failed to load health management summary" }, { status: 500 })
  }
}
