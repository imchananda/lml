-- Add civil-servant 3-period salary breakdown columns to tax_profiles (safe / idempotent)
-- Run this in Neon SQL Editor (about-my-wealth / production / neondb)

ALTER TABLE "tax_profiles"
  ADD COLUMN IF NOT EXISTS "salaryQ1" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "salaryMid" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "salaryQ4" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "extraIncome" DOUBLE PRECISION NOT NULL DEFAULT 0;
