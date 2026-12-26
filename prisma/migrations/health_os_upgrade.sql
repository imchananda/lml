-- Personal Health OS Upgrade (Additive Only / Safe to Re-run)
-- รันได้บน Neon SQL Editor ต่อจาก health_management.sql โดยไม่ลบข้อมูลเดิม

-- 1) Expand health_profiles with daily goals
ALTER TABLE "health_profiles"
  ADD COLUMN IF NOT EXISTS "targetWeightKg" DOUBLE PRECISION DEFAULT 55,
  ADD COLUMN IF NOT EXISTS "calorieMin" INTEGER DEFAULT 1500,
  ADD COLUMN IF NOT EXISTS "calorieMax" INTEGER DEFAULT 1700,
  ADD COLUMN IF NOT EXISTS "proteinMinG" INTEGER DEFAULT 80,
  ADD COLUMN IF NOT EXISTS "proteinMaxG" INTEGER DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "fiberMinG" INTEGER DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "fiberMaxG" INTEGER DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "workoutGoalMin" INTEGER DEFAULT 15,
  ADD COLUMN IF NOT EXISTS "workoutGoalMax" INTEGER DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "stepsGoal" INTEGER DEFAULT 6000;

-- 2) Expand health_checklist_templates for Timeline & Workday/Holiday
ALTER TABLE "health_checklist_templates"
  ADD COLUMN IF NOT EXISTS "endTime" TEXT,
  ADD COLUMN IF NOT EXISTS "dayType" TEXT NOT NULL DEFAULT 'ALL',
  ADD COLUMN IF NOT EXISTS "isConditional" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "autoSyncKey" TEXT;

-- 3) Expand medications to support Medication & Supplement separation
ALTER TABLE "medications"
  ADD COLUMN IF NOT EXISTS "itemType" TEXT NOT NULL DEFAULT 'MEDICATION',
  ADD COLUMN IF NOT EXISTS "brand" TEXT,
  ADD COLUMN IF NOT EXISTS "activeIngredients" TEXT,
  ADD COLUMN IF NOT EXISTS "prescriber" TEXT,
  ADD COLUMN IF NOT EXISTS "remainingStock" INTEGER,
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE';

-- 4) Expand calorie_logs
ALTER TABLE "calorie_logs"
  ADD COLUMN IF NOT EXISTS "mealTime" TEXT,
  ADD COLUMN IF NOT EXISTS "fiberG" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "sodiumMg" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "isEstimate" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "isTrigger" BOOLEAN NOT NULL DEFAULT false;

-- 5) Expand workout_logs
ALTER TABLE "workout_logs"
  ADD COLUMN IF NOT EXISTS "programId" TEXT,
  ADD COLUMN IF NOT EXISTS "painBefore" INTEGER,
  ADD COLUMN IF NOT EXISTS "painAfter" INTEGER,
  ADD COLUMN IF NOT EXISTS "effortLevel" INTEGER,
  ADD COLUMN IF NOT EXISTS "recoveryStatus" TEXT;

-- 6) Expand food_items
ALTER TABLE "food_items"
  ADD COLUMN IF NOT EXISTS "categoryGroup" TEXT,
  ADD COLUMN IF NOT EXISTS "mealType" TEXT,
  ADD COLUMN IF NOT EXISTS "fiberG" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "sodiumMg" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "isEstimate" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "isFavorite" BOOLEAN NOT NULL DEFAULT false;

-- 7) meal_plan_entries
CREATE TABLE IF NOT EXISTS "meal_plan_entries" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "mealType" TEXT NOT NULL,
  "foodItemId" TEXT,
  "foodName" TEXT NOT NULL,
  "servings" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "calories" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "meal_plan_entries_userId_dateKey_idx" ON "meal_plan_entries"("userId", "dateKey");

-- 8) workout_programs
CREATE TABLE IF NOT EXISTS "workout_programs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "dayOfWeek" JSONB,
  "rounds" INTEGER NOT NULL DEFAULT 2,
  "estMinutes" INTEGER NOT NULL DEFAULT 25,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "workout_programs_userId_idx" ON "workout_programs"("userId");

-- 9) workout_exercises
CREATE TABLE IF NOT EXISTS "workout_exercises" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "sets" INTEGER,
  "reps" TEXT,
  "durationSec" INTEGER,
  "restSec" INTEGER DEFAULT 45,
  "instructions" TEXT,
  "referenceUrl" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "programId" TEXT NOT NULL REFERENCES "workout_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "workout_exercises_programId_idx" ON "workout_exercises"("programId");
