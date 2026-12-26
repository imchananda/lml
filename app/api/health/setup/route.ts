import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import {
  DEFAULT_ALERT_RULES,
  DEFAULT_CONDITIONS_TEMPLATE,
  DEFAULT_DAILY_ROUTINE,
  DEFAULT_SYMPTOM_TEMPLATES,
} from "@/lib/health-management"
import {
  OS_FOOD_LIBRARY_DEFAULTS,
  OS_MED_AND_SUPPLEMENT_TEMPLATES,
  OS_TIMELINE_TEMPLATES,
  OS_WORKOUT_PROGRAMS,
} from "@/lib/health-os-defaults"

export const dynamic = "force-dynamic"

/**
 * User-triggered idempotent starter setup for Personal Health OS.
 * Never overwrites existing user records or exposes data publicly.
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
      foods: 0,
      workoutPrograms: 0,
    }

    // 1. HealthProfile
    const existingProfile = await prisma.healthProfile.findUnique({ where: { userId } })
    if (!existingProfile) {
      await prisma.healthProfile.create({
        data: {
          userId,
          heightCm: 167,
          gender: "MALE",
          activityLevel: "MODERATE",
          targetWeightKg: 55,
          calorieMin: 1500,
          calorieMax: 1700,
          proteinMinG: 80,
          proteinMaxG: 100,
          fiberMinG: 25,
          fiberMaxG: 30,
          waterGoalMl: 2000,
          sleepGoalMinutes: 450,
          workoutGoalMin: 15,
          workoutGoalMax: 30,
          stepsGoal: 6000,
          wakeTime: "05:15",
          currentBedtime: "00:00",
          targetBedtime: "22:00",
          dailyRoutine: DEFAULT_DAILY_ROUTINE,
        },
      })
      added.profile = true
    }

    // 2. Conditions
    const condCount = await prisma.healthCondition.count({ where: { userId } })
    if (condCount === 0) {
      await prisma.healthCondition.createMany({
        data: DEFAULT_CONDITIONS_TEMPLATE.map((c) => ({ ...c, userId })),
      })
      added.conditions = DEFAULT_CONDITIONS_TEMPLATE.length
    }

    // 3. 21-slot OS Daily Timeline (only if user has no checklist templates yet)
    const checkCount = await prisma.healthChecklistTemplate.count({ where: { userId } })
    if (checkCount === 0) {
      await prisma.healthChecklistTemplate.createMany({
        data: OS_TIMELINE_TEMPLATES.map((t) => ({ ...t, userId })),
      })
      added.checklist = OS_TIMELINE_TEMPLATES.length
    }

    // 4. Medications & Supplements (only add missing names)
    const existingMeds = await prisma.medication.findMany({ where: { userId }, select: { name: true } })
    const medNames = new Set(existingMeds.map((m) => m.name.toLowerCase()))
    const missingMeds = OS_MED_AND_SUPPLEMENT_TEMPLATES.filter((m) => !medNames.has(m.name.toLowerCase()))
    if (missingMeds.length > 0) {
      await prisma.medication.createMany({
        data: missingMeds.map((m) => ({
          ...m,
          userId,
          startDate: new Date(),
        })),
      })
      added.medications = missingMeds.length
    }

    // 5. Configurable Symptom Templates
    const existingSymptoms = await prisma.symptomTemplate.findMany({ where: { userId }, select: { categoryKey: true } })
    const symKeys = new Set(existingSymptoms.map((s) => s.categoryKey))
    const missingSyms = DEFAULT_SYMPTOM_TEMPLATES.filter((s) => !symKeys.has(s.categoryKey))
    if (missingSyms.length > 0) {
      await prisma.symptomTemplate.createMany({
        data: missingSyms.map((s) => ({ ...s, userId })),
      })
      added.symptomTemplates = missingSyms.length
    }

    // 6. Alert Rules
    const existingRules = await prisma.healthAlertRule.findMany({ where: { userId }, select: { ruleKey: true } })
    const ruleKeys = new Set(existingRules.map((r) => r.ruleKey))
    const missingRules = DEFAULT_ALERT_RULES.filter((r) => !ruleKeys.has(r.ruleKey))
    if (missingRules.length > 0) {
      await prisma.healthAlertRule.createMany({
        data: missingRules.map((r) => ({ ...r, userId })),
      })
      added.alertRules = missingRules.length
    }

    // 7. 5-Category Food Library (26 default menus, skip existing names)
    const existingFoods = await prisma.foodItem.findMany({ where: { userId }, select: { name: true } })
    const foodNames = new Set(existingFoods.map((f) => f.name.toLowerCase()))
    const missingFoods = OS_FOOD_LIBRARY_DEFAULTS.filter((f) => !foodNames.has(f.name.toLowerCase()))
    if (missingFoods.length > 0) {
      await prisma.foodItem.createMany({
        data: missingFoods.map((f) => ({
          ...f,
          isCustom: true,
          userId,
        })),
      })
      added.foods = missingFoods.length
    }

    // 8. Home Workout Programs A / B / C (only if missing)
    const existingProgs = await prisma.workoutProgram.findMany({ where: { userId }, select: { code: true } })
    const progCodes = new Set(existingProgs.map((p) => p.code))
    for (const prog of OS_WORKOUT_PROGRAMS) {
      if (progCodes.has(prog.code)) continue
      await prisma.workoutProgram.create({
        data: {
          userId,
          code: prog.code,
          name: prog.name,
          description: prog.description,
          dayOfWeek: prog.dayOfWeek,
          rounds: prog.rounds,
          estMinutes: prog.estMinutes,
          exercises: {
            create: prog.exercises,
          },
        },
      })
      added.workoutPrograms += 1
    }

    return NextResponse.json({ success: true, added })
  } catch (error) {
    console.error("Health OS setup error:", error)
    return NextResponse.json({ error: "สร้างรายการตั้งต้นไม่สำเร็จ" }, { status: 500 })
  }
}
