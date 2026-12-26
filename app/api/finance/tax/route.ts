import { getCurrentUserId } from '@/lib/auth-helper'
import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const taxProfileUpdateSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  estimatedIncome: z.coerce.number().min(0).default(0),
  salaryQ1: z.coerce.number().min(0).default(0),
  salaryMid: z.coerce.number().min(0).default(0),
  salaryQ4: z.coerce.number().min(0).default(0),
  extraIncome: z.coerce.number().min(0).default(0),
  bonus: z.coerce.number().min(0).default(0),
  hasSpouse: z.boolean().default(false),
  childrenCount: z.coerce.number().int().min(0).default(0),
  parentsCount: z.coerce.number().int().min(0).default(0),
  providentFund: z.coerce.number().min(0).default(0),
  lifeInsurance: z.coerce.number().min(0).default(0),
  healthInsurance: z.coerce.number().min(0).default(0),
  pensionInsurance: z.coerce.number().min(0).default(0),
  ssf: z.coerce.number().min(0).default(0),
  rmf: z.coerce.number().min(0).default(0),
  thaiEsg: z.coerce.number().min(0).default(0),
  socialSecurity: z.coerce.number().min(0).default(0),
  homeLoanInterest: z.coerce.number().min(0).default(0),
  donations: z.coerce.number().min(0).default(0),
  eduDonations: z.coerce.number().min(0).default(0),
  otherDeductions: z.coerce.number().min(0).default(0),
})

export async function GET(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const year = Number(searchParams.get('year')) || new Date().getFullYear()

  // ดึงข้อมูล TaxProfile ของปีที่ระบุ ถ้าไม่มีให้สร้างใหม่ (upsert ไม่ได้เพราะยังไม่มี)
  let profile = await prisma.taxProfile.findUnique({
    where: {
      userId_year: {
        userId: userId,
        year: year
      }
    }
  })

  // ถ้ายังไม่เคยมี ให้คืนค่าเริ่มต้น (หรือจะ create เลยก็ได้)
  if (!profile) {
    // ประมาณการรายได้จาก Transaction ที่เป็น INCOME ในปีนั้น (เป็นตัวอย่างเบื้องต้น)
    const incomeTransactions = await prisma.transaction.findMany({
      where: {
        userId: userId,
        type: 'INCOME',
        date: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lt: new Date(Date.UTC(year + 1, 0, 1))
        }
      }
    })
    
    const userRecord = await prisma.user.findUnique({ where: { id: userId }, select: { monthlyIncome: true } })
    const estimatedIncome = incomeTransactions.reduce((sum, tx) => sum + tx.amount, 0) || (userRecord?.monthlyIncome || 0) * 12 || 0;

    profile = await prisma.taxProfile.create({
      data: {
        userId: userId,
        year: year,
        estimatedIncome: estimatedIncome,
        bonus: 0,
        socialSecurity: 0, // ข้าราชการไม่มีประกันสังคม
      }
    })
  }

  // ดึงข้อมูลการลงทุนจริงๆ ในปีนั้นมาแสดงเป็น Actual
  const investmentTxs = await prisma.investmentTransaction.findMany({
    where: {
      type: 'BUY',
      date: {
        gte: new Date(Date.UTC(year, 0, 1)),
        lt: new Date(Date.UTC(year + 1, 0, 1))
      },
      investment: {
        userId: userId
      }
    },
    include: {
      investment: true
    }
  })

  let actualGpf = 0;
  let actualSsf = 0;
  let actualRmf = 0;
  let actualThaiEsg = 0;

  investmentTxs.forEach(tx => {
    const val = tx.quantity * tx.price + (tx.fee || 0);
    const name = tx.investment.name.toUpperCase();
    const note = (tx.investment.notes || '').toUpperCase();
    
    if (name.includes('กบข') || name.includes('GPF') || note.includes('กบข') || note.includes('GPF')) actualGpf += val;
    else if (name.includes('SSF') || note.includes('SSF')) actualSsf += val;
    else if (name.includes('RMF') || note.includes('RMF')) actualRmf += val;
    else if (name.includes('ESG') || note.includes('ESG') || note.includes('TESG')) actualThaiEsg += val;
  })

  // Fallback: detect settled GPF expense transactions if no investment transactions logged yet
  if (actualGpf === 0) {
    const gpfTxs = await prisma.transaction.findMany({
      where: {
        userId: userId,
        type: 'EXPENSE',
        isSettled: true,
        date: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lt: new Date(Date.UTC(year + 1, 0, 1))
        },
      },
      select: { amount: true, description: true, note: true }
    })
    gpfTxs.forEach((t) => {
      if (/(กบข|gpf)/i.test(`${t.description || ''} ${t.note || ''}`)) {
        actualGpf += t.amount
      }
    })
  }

  // Yearly income history from TaxProfile + settled INCOME transactions (no migration required)
  const [allProfiles, allIncomeTxs] = await Promise.all([
    prisma.taxProfile.findMany({
      where: { userId: userId },
      orderBy: { year: 'asc' },
      select: { year: true, estimatedIncome: true, bonus: true, providentFund: true },
    }),
    prisma.transaction.findMany({
      where: { userId: userId, type: 'INCOME', isSettled: true },
      select: { date: true, amount: true },
    }),
  ])

  const actualByYear = new Map<number, number>()
  allIncomeTxs.forEach((tx) => {
    const y = new Date(tx.date).getUTCFullYear()
    actualByYear.set(y, (actualByYear.get(y) || 0) + tx.amount)
  })

  const profileByYear = new Map<number, { estimatedIncome: number; gpf: number }>()
  allProfiles.forEach((p) => {
    profileByYear.set(p.year, {
      estimatedIncome: (p.estimatedIncome || 0) + (p.bonus || 0),
      gpf: p.providentFund || 0,
    })
  })

  const yearsSet = new Set<number>([...profileByYear.keys(), ...actualByYear.keys()])
  const sortedYears = Array.from(yearsSet).sort((a, b) => a - b)

  const yearlyHistory = sortedYears.map((y, idx) => {
    const prof = profileByYear.get(y)
    const estimatedIncome = Math.round((prof?.estimatedIncome ?? 0) * 100) / 100
    const actualIncome = Math.round((actualByYear.get(y) ?? 0) * 100) / 100
    const gpf = Math.round((prof?.gpf ?? 0) * 100) / 100
    const primary = estimatedIncome > 0 ? estimatedIncome : actualIncome
    const prevYear = idx > 0 ? sortedYears[idx - 1] : null
    const prevProf = prevYear !== null ? profileByYear.get(prevYear) : null
    const prevPrimary =
      prevYear !== null
        ? (prevProf?.estimatedIncome ?? 0) > 0
          ? prevProf!.estimatedIncome
          : actualByYear.get(prevYear) ?? 0
        : 0
    const growthPct =
      prevPrimary > 0 ? Math.round(((primary - prevPrimary) / prevPrimary) * 1000) / 10 : null

    return {
      year: y,
      estimatedIncome,
      actualIncome,
      gpf,
      growthPct,
    }
  })

  return NextResponse.json({
    profile,
    actualInvestments: {
      gpf: Math.round(actualGpf * 100) / 100,
      ssf: Math.round(actualSsf * 100) / 100,
      rmf: Math.round(actualRmf * 100) / 100,
      thaiEsg: Math.round(actualThaiEsg * 100) / 100,
    },
    yearlyHistory,
  })
}

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const parsed = taxProfileUpdateSchema.parse(body)
    const { year, ...data } = parsed

    // Explicitly whitelisted fields only (strips id, userId, createdAt, updatedAt)
    const profile = await prisma.taxProfile.upsert({
      where: {
        userId_year: {
          userId: userId,
          year,
        },
      },
      update: data,
      create: {
        userId: userId,
        year,
        ...data,
      },
    })

    return NextResponse.json(profile)
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
    }
    console.error('Tax profile save error:', error)
    return NextResponse.json(
      { error: error?.message || 'บันทึกแผนภาษีไม่สำเร็จ' },
      { status: 500 }
    )
  }
}
