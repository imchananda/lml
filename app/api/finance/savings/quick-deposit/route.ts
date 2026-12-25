import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const depositSchema = z.object({
  potId: z.string().min(1),
  amount: z.number().positive(),
  note: z.string().optional(),
})

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const { potId, amount, note } = depositSchema.parse(body)

    const pot = await prisma.savingPot.findUnique({ where: { id: potId } })
    if (!pot || pot.userId !== userId) {
      return NextResponse.json({ error: 'Saving pot not found' }, { status: 404 })
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.savingTransaction.create({
        data: {
          potId,
          amount,
          type: 'DEPOSIT',
          note: note || 'โอนออมอัตโนมัติจากรายรับ-รายจ่าย',
        },
      })
      return tx.savingPot.update({
        where: { id: potId },
        data: { savedAmount: { increment: amount } },
      })
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to deposit to saving pot' }, { status: 500 })
  }
}
