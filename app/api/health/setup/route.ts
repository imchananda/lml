import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import {
  DEFAULT_ALERT_RULES,
  DEFAULT_CHECKLIST_TEMPLATES,
  DEFAULT_CONDITIONS_TEMPLATE,
  DEFAULT_DAILY_ROUTINE,
  DEFAULT_MEDICATIONS_TEMPLATE,
  DEFAULT_SYMPTOM_TEMPLATES,
} from "@/lib/health-management"

export const dynamic = "force-dynamic"

/**
 * User-triggered idempotent starter setup for Personal Health Management.
 * Never overwrites existing user data or runs publicly without authentication.
 */
export async function POST() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const added = {
      profile: false,
      conditions: 0,
      checklist: 0,
      medications: 0,
      symptomTemplates: 0,
      alertRules: 0,
    }

    // 1. HealthProfile (only create if missing; keep existing height/gender/activity intact)
    const existingProfile = await prisma.healthProfile.findUnique({ where: { userId } })
    if (!existingProfile) {
      await prisma.healthProfile.create({
        data: {
          userId,
          heightCm: 167,
          gender: "MALE",
          activityLevel: "MODERATE",
          waterGoalMl: 2000,
          sleepGoalMinutes: 450,
          wakeTime: "05:15",
          currentBedtime: "00:00",
          targetBedtime: "22:00",
          dailyRoutine: DEFAULT_DAILY_ROUTINE,
        },
      })
      added.profile = true
    } else if (!existingProfile.dailyRoutine) {
      await prisma.healthProfile.update({
        where: { userId },
        data: { dailyRoutine: DEFAULT_DAILY_ROUTINE },
      })
    }

    // 2. Dynamic Health Conditions (only if user has none)
    const conditionCount = await prisma.healthCondition.count({ where: { userId } })
    if (conditionCount === 0) {
      await prisma.healthCondition.createMany({
        data: DEFAULT_CONDITIONS_TEMPLATE.map((c) => ({ ...c, userId })),
      })
      added.conditions = DEFAULT_CONDITIONS_TEMPLATE.length
    }

    // 3. Daily Health Checklist Templates (only if user has none)
    const checklistCount = await prisma.healthChecklistTemplate.count({ where: { userId } })
    if (checklistCount === 0) {
      await prisma.healthChecklistTemplate.createMany({
        data: DEFAULT_CHECKLIST_TEMPLATES.map((t) => ({ ...t, userId })),
      })
      added.checklist = DEFAULT_CHECKLIST_TEMPLATES.length
    }

    // 4. Medications (only if user has none)
    const medCount = await prisma.medication.count({ where: { userId } })
    if (medCount === 0) {
      await prisma.medication.createMany({
        data: DEFAULT_MEDICATIONS_TEMPLATE.map((m) => ({
          ...m,
          userId,
          startDate: new Date(),
        })),
      })
      added.medications = DEFAULT_MEDICATIONS_TEMPLATE.length
    }

    // 5. Configurable Symptom Templates (only add missing categoryKeys)
    const existingSymptoms = await prisma.symptomTemplate.findMany({
      where: { userId },
      select: { categoryKey: true },
    })
    const existingKeys = new Set(existingSymptoms.map((s) => s.categoryKey))
    const missingSymptoms = DEFAULT_SYMPTOM_TEMPLATES.filter((s) => !existingKeys.has(s.categoryKey))
    if (missingSymptoms.length > 0) {
      await prisma.symptomTemplate.createMany({
        data: missingSymptoms.map((s) => ({ ...s, userId })),
      })
      added.symptomTemplates = missingSymptoms.length
    }

    // 6. Health Alert Rules (only add missing ruleKeys)
    const existingRules = await prisma.healthAlertRule.findMany({
      where: { userId },
      select: { ruleKey: true },
    })
    const existingRuleKeys = new Set(existingRules.map((r) => r.ruleKey))
    const missingRules = DEFAULT_ALERT_RULES.filter((r) => !existingRuleKeys.has(r.ruleKey))
    if (missingRules.length > 0) {
      await prisma.healthAlertRule.createMany({
        data: missingRules.map((r) => ({ ...r, userId })),
      })
      added.alertRules = missingRules.length
    }

    return NextResponse.json({ success: true, added })
  } catch (error) {
    console.error("Health setup error:", error)
    return NextResponse.json({ error: "สร้างรายการตั้งต้นไม่สำเร็จ" }, { status: 500 })
  }
}
