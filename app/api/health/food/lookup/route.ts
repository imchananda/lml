import { NextRequest, NextResponse } from "next/server"
import { getCurrentUserId } from "@/lib/auth-helper"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { generateText } from "ai"

export const dynamic = "force-dynamic"

export type LookupFoodResult = {
  name: string
  calories: number
  proteinG: number | null
  carbsG: number | null
  fatG: number | null
  fiberG: number | null
  sodiumMg: number | null
  categoryGroup: string | null
  isEstimate: boolean
  source: "ai" | "off"
  servingLabel?: string
}

const VALID_CATEGORIES = new Set([
  "7-Eleven",
  "ร้านอาหารตามสั่ง",
  "ร้านก๋วยเตี๋ยว",
  "อาหารทำเอง",
  "อาหารว่าง",
])

function toNumOrNull(v: unknown, decimals = 1): number | null {
  if (v === null || v === undefined || v === "") return null
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return null
  const factor = Math.pow(10, decimals)
  return Math.round(n * factor) / factor
}

async function searchWithAI(query: string): Promise<LookupFoodResult[]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY
  if (!apiKey) {
    throw new Error("ยังไม่ได้ตั้งค่า GOOGLE_GENERATIVE_AI_API_KEY สำหรับค้นหาด้วย AI")
  }

  const genAI = createGoogleGenerativeAI({ apiKey })

  const prompt = `คุณคือนักโภชนาการอาหารไทย ให้ประมาณค่าโภชนาการสำหรับคำค้นหา "${query}"
คืนค่าเป็น JSON Array เท่านั้น (ไม่ต้องมีคำอธิบายหรือ markdown) จำนวน 1 ถึง 4 ตัวเลือกที่พบบ่อยในประเทศไทย (เช่น ปริมาณต่างกัน หรือแบบทั่วไปกับแบบคลีน/ไม่ทอด)

โครงสร้างแต่ละรายการ:
{
  "name": "ชื่ออาหารภาษาไทยพร้อมปริมาณ เช่น ข้าวกะเพราหมูสับ (1 จาน)",
  "calories": ตัวเลขจำนวนเต็ม (kcal),
  "proteinG": ตัวเลขทศนิยม 1 ตำแหน่ง (กรัม),
  "carbsG": ตัวเลขทศนิยม 1 ตำแหน่ง (กรัม),
  "fatG": ตัวเลขทศนิยม 1 ตำแหน่ง (กรัม),
  "fiberG": ตัวเลขทศนิยม 1 ตำแหน่ง (กรัม),
  "sodiumMg": ตัวเลขจำนวนเต็ม (มิลลิกรัม),
  "categoryGroup": เลือกได้เฉพาะ "7-Eleven" | "ร้านอาหารตามสั่ง" | "ร้านก๋วยเตี๋ยว" | "อาหารทำเอง" | "อาหารว่าง" | null,
  "servingLabel": "เช่น 1 จาน / 1 ถ้วย / 100 กรัม"
}`

  const result = await generateText({
    model: genAI("gemini-2.5-flash"),
    prompt,
  })

  const rawText = result.text || ""
  const jsonMatch = rawText.match(/\[[\s\S]*\]/)
  if (!jsonMatch) return []

  const parsed = JSON.parse(jsonMatch[0])
  if (!Array.isArray(parsed)) return []

  return parsed
    .slice(0, 5)
    .map((item: any): LookupFoodResult | null => {
      const name = String(item?.name || "").trim()
      const calories = Math.round(Number(item?.calories))
      if (!name || !Number.isFinite(calories) || calories < 0) return null
      const cat = typeof item?.categoryGroup === "string" && VALID_CATEGORIES.has(item.categoryGroup)
        ? item.categoryGroup
        : null
      return {
        name,
        calories,
        proteinG: toNumOrNull(item?.proteinG, 1),
        carbsG: toNumOrNull(item?.carbsG, 1),
        fatG: toNumOrNull(item?.fatG, 1),
        fiberG: toNumOrNull(item?.fiberG, 1),
        sodiumMg: toNumOrNull(item?.sodiumMg, 0),
        categoryGroup: cat,
        isEstimate: true,
        source: "ai",
        servingLabel: item?.servingLabel ? String(item.servingLabel) : undefined,
      }
    })
    .filter((x): x is LookupFoodResult => x !== null)
}

async function searchOpenFoodFacts(query: string): Promise<LookupFoodResult[]> {
  const url = new URL("https://world.openfoodfacts.org/cgi/search.pl")
  url.searchParams.set("search_terms", query)
  url.searchParams.set("search_simple", "1")
  url.searchParams.set("action", "process")
  url.searchParams.set("json", "1")
  url.searchParams.set("page_size", "12")
  url.searchParams.set("fields", "product_name,product_name_th,brands,nutriments,serving_size")

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": "AboutMyWealth/1.0 (personal-health-tracker)" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  })

  if (!res.ok) {
    throw new Error("ไม่สามารถเชื่อมต่อ Open Food Facts ได้ในขณะนี้")
  }

  const data = await res.json()
  const products: any[] = Array.isArray(data?.products) ? data.products : []

  const results: LookupFoodResult[] = []
  for (const p of products) {
    const rawName = String(p?.product_name_th || p?.product_name || "").trim()
    if (!rawName) continue
    const brand = String(p?.brands || "").split(",")[0].trim()
    const n = p?.nutriments || {}

    const hasServing = n["energy-kcal_serving"] != null && Number.isFinite(Number(n["energy-kcal_serving"]))
    const kcalRaw = hasServing ? n["energy-kcal_serving"] : n["energy-kcal_100g"]
    const kcal = Math.round(Number(kcalRaw))
    if (!Number.isFinite(kcal) || kcal <= 0) continue

    const suffix = hasServing ? "serving" : "100g"
    const sodiumG = n[`sodium_${suffix}`]
    const saltG = n[`salt_${suffix}`]
    let sodiumMg: number | null = null
    if (sodiumG != null && Number.isFinite(Number(sodiumG))) {
      sodiumMg = Math.round(Number(sodiumG) * 1000)
    } else if (saltG != null && Number.isFinite(Number(saltG))) {
      sodiumMg = Math.round(Number(saltG) * 400)
    }

    const servingLabel = hasServing
      ? String(p?.serving_size || "1 หน่วยบริโภค")
      : "ต่อ 100 กรัม"

    results.push({
      name: brand && !rawName.toLowerCase().includes(brand.toLowerCase())
        ? `${rawName} (${brand})`
        : rawName,
      calories: kcal,
      proteinG: toNumOrNull(n[`proteins_${suffix}`], 1),
      carbsG: toNumOrNull(n[`carbohydrates_${suffix}`], 1),
      fatG: toNumOrNull(n[`fat_${suffix}`], 1),
      fiberG: toNumOrNull(n[`fiber_${suffix}`], 1),
      sodiumMg,
      categoryGroup: "7-Eleven",
      isEstimate: false,
      source: "off",
      servingLabel,
    })

    if (results.length >= 8) break
  }

  return results
}

export async function GET(req: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const q = (searchParams.get("q") || "").trim()
  const source = searchParams.get("source") === "off" ? "off" : "ai"

  if (q.length < 2) {
    return NextResponse.json({ error: "กรุณาพิมพ์คำค้นหาอย่างน้อย 2 ตัวอักษร" }, { status: 400 })
  }

  try {
    const items = source === "off"
      ? await searchOpenFoodFacts(q)
      : await searchWithAI(q)
    return NextResponse.json({ source, query: q, items })
  } catch (err: any) {
    console.error("Food lookup error:", err)
    return NextResponse.json(
      { error: err?.message || "ค้นหาข้อมูลอาหารไม่สำเร็จ" },
      { status: 500 }
    )
  }
}
