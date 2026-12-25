-- Personal Health Management Upgrade (Additive Only / Safe to Re-run)
-- รันได้บน Neon SQL Editor โดยไม่ลบข้อมูลเดิม

-- 1) Expand health_profiles
ALTER TABLE "health_profiles"
  ADD COLUMN IF NOT EXISTS "waterGoalMl" INTEGER NOT NULL DEFAULT 2000,
  ADD COLUMN IF NOT EXISTS "waterLimitMl" INTEGER,
  ADD COLUMN IF NOT EXISTS "sleepGoalMinutes" INTEGER NOT NULL DEFAULT 450,
  ADD COLUMN IF NOT EXISTS "wakeTime" TEXT DEFAULT '05:15',
  ADD COLUMN IF NOT EXISTS "currentBedtime" TEXT DEFAULT '00:00',
  ADD COLUMN IF NOT EXISTS "targetBedtime" TEXT DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS "dailyRoutine" JSONB,
  ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- 2) health_conditions (Dynamic Health Conditions)
CREATE TABLE IF NOT EXISTS "health_conditions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "onsetNote" TEXT,
  "status" TEXT NOT NULL DEFAULT 'MONITORING',
  "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "health_conditions_userId_idx" ON "health_conditions"("userId");

-- 3) health_checklist_templates
CREATE TABLE IF NOT EXISTS "health_checklist_templates" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "scheduledTime" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isDaily" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "conditionId" TEXT REFERENCES "health_conditions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "health_checklist_templates_userId_isActive_idx" ON "health_checklist_templates"("userId", "isActive");

-- 4) health_checklist_logs
CREATE TABLE IF NOT EXISTS "health_checklist_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DONE',
  "completedAt" TIMESTAMP(3),
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "templateId" TEXT NOT NULL REFERENCES "health_checklist_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "health_checklist_logs_templateId_dateKey_key" ON "health_checklist_logs"("templateId", "dateKey");
CREATE INDEX IF NOT EXISTS "health_checklist_logs_userId_dateKey_idx" ON "health_checklist_logs"("userId", "dateKey");

-- 5) water_logs
CREATE TABLE IF NOT EXISTS "water_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "amountMl" INTEGER NOT NULL,
  "dateKey" TEXT NOT NULL,
  "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "water_logs_userId_dateKey_idx" ON "water_logs"("userId", "dateKey");

-- 6) sleep_logs
CREATE TABLE IF NOT EXISTS "sleep_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "isNap" BOOLEAN NOT NULL DEFAULT false,
  "bedTime" TIMESTAMP(3),
  "sleepTime" TIMESTAMP(3),
  "wakeTime" TIMESTAMP(3),
  "durationMinutes" INTEGER NOT NULL,
  "quality" INTEGER,
  "daytimeSleepiness" INTEGER,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "sleep_logs_userId_dateKey_idx" ON "sleep_logs"("userId", "dateKey");

-- 7) medications
CREATE TABLE IF NOT EXISTS "medications" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "dosage" DOUBLE PRECISION NOT NULL,
  "unit" TEXT NOT NULL,
  "scheduleType" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "timesJson" JSONB,
  "instructions" TEXT,
  "precautionNote" TEXT,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "labelImageUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "medications_userId_isActive_idx" ON "medications"("userId", "isActive");

-- 8) medication_logs
CREATE TABLE IF NOT EXISTS "medication_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "scheduledKey" TEXT,
  "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'TAKEN',
  "sideEffect" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "medicationId" TEXT NOT NULL REFERENCES "medications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "medication_logs_userId_dateKey_idx" ON "medication_logs"("userId", "dateKey");
CREATE INDEX IF NOT EXISTS "medication_logs_medicationId_dateKey_idx" ON "medication_logs"("medicationId", "dateKey");

-- 9) symptom_templates (Configurable Symptom Tracker)
CREATE TABLE IF NOT EXISTS "symptom_templates" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "categoryKey" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "fieldsJson" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "symptom_templates_userId_isActive_idx" ON "symptom_templates"("userId", "isActive");

-- 10) symptom_logs
CREATE TABLE IF NOT EXISTS "symptom_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "categoryKey" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "severity" INTEGER,
  "dataJson" JSONB,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "templateId" TEXT REFERENCES "symptom_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "symptom_logs_userId_dateKey_idx" ON "symptom_logs"("userId", "dateKey");
CREATE INDEX IF NOT EXISTS "symptom_logs_userId_categoryKey_idx" ON "symptom_logs"("userId", "categoryKey");

-- 11) medical_records
CREATE TABLE IF NOT EXISTS "medical_records" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "recordType" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "facility" TEXT,
  "doctor" TEXT,
  "systolic" INTEGER,
  "diastolic" INTEGER,
  "pulse" INTEGER,
  "labValuesJson" JSONB,
  "attachmentUrl" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "medical_records_userId_recordedAt_idx" ON "medical_records"("userId", "recordedAt");

-- 12) medical_appointments
CREATE TABLE IF NOT EXISTS "medical_appointments" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "appointmentAt" TIMESTAMP(3) NOT NULL,
  "facility" TEXT,
  "doctor" TEXT,
  "purpose" TEXT,
  "status" TEXT NOT NULL DEFAULT 'UPCOMING',
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "medical_appointments_userId_appointmentAt_idx" ON "medical_appointments"("userId", "appointmentAt");

-- 13) health_alert_rules
CREATE TABLE IF NOT EXISTS "health_alert_rules" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ruleKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "thresholdValue" DOUBLE PRECISION,
  "windowDays" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "health_alert_rules_userId_ruleKey_key" ON "health_alert_rules"("userId", "ruleKey");
