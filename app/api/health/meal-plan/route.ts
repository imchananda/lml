import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/auth-helper"
import { getBkkDateKey, shiftDateKey } from "@/lib/health-management"
import { z } from "zod"

export const dynamic = "force-dynamic"

const entrySchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]),
  foodItemId: z.string().nullable().optional(),
  foodName: z.string().trim().min(1),
  servings: z.number().positive().default(1),
  calories: z.number().int().min(0).default(0),
  note: z.string().nullable().optional(),
})

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const baseDate = new URL(req.url).searchParams.get("date") || getBkkDateKey()
  const startKey = shiftDateKey(baseDate, -3)
  const endKey = shiftDateKey(baseDate, 6)

  try {
    const [foods, entries] = await Promise.all([
      prisma.foodItem.findMany({
        where: { OR: [{ userId }, { userId: null }] },
        orderBy: [{ isFavorite: "desc" }, { categoryGroup: "asc" }, { name: "asc" }],
      }),
      prisma.mealPlanEntry.findMany({
        where: { userId, dateKey: { gte: startKey, lte: endKey } },
        orderBy: [{ dateKey: "asc" }, { mealType: "asc" }],
      }),
    ])
    return NextResponse.json({ baseDate, foods, entries })
  } catch {
    return NextResponse.json({ error: "Failed to load meal plan" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()

    // Quick-log a meal directly to CalorieLog (with mealTime, fiber, sodium, trigger)
    if (body?.action === "QUICK_LOG") {
      const mealType = body.mealType || "LUNCH"
      const created = await prisma.calorieLog.create({
        data: {
          userId,
          date: new Date(),
          mealType,
          mealTime: body.mealTime || null,
          foodName: String(body.foodName || "").trim(),
          calories: Math.round(Number(body.calories || 0)),
          proteinG: body.proteinG !== undefined ? Number(body.proteinG) : null,
          carbsG: body.carbsG !== undefined ? Number(body.carbsG) : null,
          fatG: body.fatG !== undefined ? Number(body.fatG) : null,
          fiberG: body.fiberG !== undefined ? Number(body.fiberG) : null,
          sodiumMg: body.sodiumMg !== undefined ? Number(body.sodiumMg) : null,
          isEstimate: body.isEstimate !== false,
          isTrigger: Boolean(body.isTrigger),
          note: body.note || null,
        },
      })
      return NextResponse.json(created, { status: 201 })
    }

    // Toggle favorite on a FoodItem
    if (body?.action === "TOGGLE_FAV" && body?.foodId) {
      const food = await prisma.foodItem.findFirst({ where: { id: body.foodId, userId } })
      if (!food) return NextResponse.json({ error: "Not found" }, { status: 404 })
      const updated = await prisma.foodItem.update({
        where: { id: food.id },
        data: { isFavorite: !food.isFavorite },
      })
      return NextResponse.json(updated)
    }

    // Create meal plan entry
    const data = entrySchema.parse(body)
    const entry = await prisma.mealPlanEntry.create({
      data: {
        userId,
        dateKey: data.dateKey,
        mealType: data.mealType,
        foodItemId: data.foodItemId ?? null,
        foodName: data.foodName,
        servings: data.servings,
        calories: data.calories,
        note: data.note ?? null,
      },
    })
    return NextResponse.json(entry, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: "Failed to save meal plan" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const id = new URL(req.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
    const existing = await prisma.mealPlanEntry.findFirst({ where: { id, userId } })
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
    await prisma.mealPlanEntry.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete entry" }, { status: 500 })
  }
}
