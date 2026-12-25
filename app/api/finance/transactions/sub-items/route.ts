import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const createSubItemSchema = z.object({
  transactionId: z.string().min(1),
  title: z.string().trim().min(1, 'กรุณาระบุชื่อรายการย่อย'),
  amount: z.number().positive('จำนวนเงินต้องมากกว่า 0'),
  date: z.string().optional().transform((str) => (str ? new Date(str) : new Date())),
  note: z.string().optional(),
})

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const data = createSubItemSchema.parse(body)

    // Verify ownership of parent transaction
    const parent = await prisma.transaction.findUnique({
      where: { id: data.transactionId },
      select: { id: true, userId: true },
    })
    if (!parent || parent.userId !== userId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const subItem = await prisma.transactionSubItem.create({
      data: {
        transactionId: data.transactionId,
        title: data.title,
        amount: data.amount,
        date: data.date,
        note: data.note,
      },
    })

    return NextResponse.json(subItem, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to create sub-item' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    // Verify ownership via parent transaction
    const existing = await prisma.transactionSubItem.findUnique({
      where: { id },
      include: { transaction: { select: { userId: true } } },
    })
    if (!existing || existing.transaction.userId !== userId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    await prisma.transactionSubItem.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete sub-item' }, { status: 500 })
  }
}
