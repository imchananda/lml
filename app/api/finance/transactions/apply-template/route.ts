import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const applySchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
})

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const { month, year } = applySchema.parse(body)

    const monthStart = new Date(Date.UTC(year, month - 1, 1))
    const monthEnd = new Date(Date.UTC(year, month, 1))
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()

    // Fetch active monthly standard items + already-instantiated recurring transactions for this month
    const [templates, existingTxs] = await Promise.all([
      prisma.recurringItem.findMany({
        where: {
          userId,
          isActive: true,
        },
        orderBy: [{ type: 'asc' }, { dayOfMonth: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.transaction.findMany({
        where: {
          userId,
          date: { gte: monthStart, lt: monthEnd },
          recurringId: { not: null },
        },
        select: { recurringId: true },
      }),
    ])

    const existingRecurringIds = new Set(
      existingTxs.map((t) => t.recurringId).filter((id): id is string => Boolean(id))
    )

    const missingTemplates = templates.filter((tpl) => !existingRecurringIds.has(tpl.id))

    if (missingTemplates.length > 0) {
      await prisma.transaction.createMany({
        data: missingTemplates.map((tpl) => {
          const day = Math.min(Math.max(tpl.dayOfMonth || 1, 1), daysInMonth)
          return {
            userId,
            amount: tpl.amount,
            type: tpl.type,
            description: tpl.name,
            note: 'สร้างจากรายการมาตรฐานประจำเดือน',
            date: new Date(Date.UTC(year, month - 1, day)),
            categoryId: tpl.categoryId || null,
            recurringId: tpl.id,
            isSettled: false,
          }
        }),
      })
    }

    const updatedTransactions = await prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: monthStart, lt: monthEnd },
      },
      include: {
        category: true,
        subItems: {
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
      },
      orderBy: { date: 'desc' },
    })

    return NextResponse.json({
      addedCount: missingTemplates.length,
      skippedCount: templates.length - missingTemplates.length,
      totalTemplates: templates.length,
      transactions: updatedTransactions,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to apply monthly template' }, { status: 500 })
  }
}
