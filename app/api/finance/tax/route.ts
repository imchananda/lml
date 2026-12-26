import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const year = Number(searchParams.get('year')) || new Date().getFullYear()

  // ดึงข้อมูล TaxProfile ของปีที่ระบุ ถ้าไม่มีให้สร้างใหม่ (upsert ไม่ได้เพราะยังไม่มี)
  let profile = await prisma.taxProfile.findUnique({
    where: {
      userId_year: {
        userId: session.user.id,
        year: year
      }
    }
  })

  // ถ้ายังไม่เคยมี ให้คืนค่าเริ่มต้น (หรือจะ create เลยก็ได้)
  if (!profile) {
    // ประมาณการรายได้จาก Transaction ที่เป็น INCOME ในปีนั้น (เป็นตัวอย่างเบื้องต้น)
    const incomeTransactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        type: 'INCOME',
        date: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lt: new Date(Date.UTC(year + 1, 0, 1))
        }
      }
    })
    
    const estimatedIncome = incomeTransactions.reduce((sum, tx) => sum + tx.amount, 0) || (session.user as any).monthlyIncome * 12 || 0;

    profile = await prisma.taxProfile.create({
      data: {
        userId: session.user.id,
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
        userId: session.user.id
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
        userId: session.user.id,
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

  return NextResponse.json({
    profile,
    actualInvestments: {
      gpf: Math.round(actualGpf * 100) / 100,
      ssf: Math.round(actualSsf * 100) / 100,
      rmf: Math.round(actualRmf * 100) / 100,
      thaiEsg: Math.round(actualThaiEsg * 100) / 100,
    }
  })
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const { year, ...data } = body

  if (!year) {
    return NextResponse.json({ error: 'Year is required' }, { status: 400 })
  }

  // อัปเดตหรือสร้าง TaxProfile
  const profile = await prisma.taxProfile.upsert({
    where: {
      userId_year: {
        userId: session.user.id,
        year: year
      }
    },
    update: {
      ...data
    },
    create: {
      userId: session.user.id,
      year: year,
      ...data
    }
  })

  return NextResponse.json(profile)
}
