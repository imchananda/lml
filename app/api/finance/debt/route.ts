import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { DebtType } from '@prisma/client'

export const dynamic = 'force-dynamic'

const createDebtSchema = z.object({
  name: z.string().trim().min(1, 'กรุณาระบุชื่อหนี้'),
  type: z.nativeEnum(DebtType).default(DebtType.OTHER),
  totalAmount: z.number().positive('ยอดหนี้ทั้งหมดต้องมากกว่า 0'),
  currentBalance: z.number().min(0).optional(),
  interestRate: z.number().min(0).default(0),
  minimumPayment: z.number().min(0).default(0),
  dueDate: z.number().int().min(1).max(31).optional().nullable(),
  notes: z.string().optional().nullable(),
})

const payDebtSchema = z.object({
  id: z.string().min(1),
  action: z.literal('PAY'),
  amount: z.number().positive('ยอดชำระต้องมากกว่า 0'),
  note: z.string().optional(),
  date: z.string().optional().transform((s) => (s ? new Date(s) : new Date())),
  logTransaction: z.boolean().optional().default(true),
  applyInterest: z.boolean().optional().default(true),
  customInterest: z.number().min(0).optional(),
})

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function parsePrincipalFromNote(note: string | null | undefined, fallbackAmount: number): number {
  if (!note) return fallbackAmount
  const m = note.match(/เงินต้น\s*฿?([\d,]+(?:\.\d+)?)/)
  if (!m) return fallbackAmount
  const val = Number(m[1].replace(/,/g, ''))
  return Number.isFinite(val) && val >= 0 ? val : fallbackAmount
}

const updateDebtSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).optional(),
  type: z.nativeEnum(DebtType).optional(),
  totalAmount: z.number().positive().optional(),
  currentBalance: z.number().min(0).optional(),
  interestRate: z.number().min(0).optional(),
  minimumPayment: z.number().min(0).optional(),
  dueDate: z.number().int().min(1).max(31).optional().nullable(),
  notes: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
})

export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const debts = await prisma.debt.findMany({
      where: { userId, isActive: true },
      include: {
        payments: {
          orderBy: { date: 'desc' },
          take: 12,
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(debts)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch debts' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const data = createDebtSchema.parse(body)

    const debt = await prisma.debt.create({
      data: {
        userId,
        name: data.name,
        type: data.type,
        totalAmount: data.totalAmount,
        currentBalance: data.currentBalance ?? data.totalAmount,
        interestRate: data.interestRate,
        minimumPayment: data.minimumPayment,
        dueDate: data.dueDate ?? null,
        notes: data.notes ?? null,
        asOfDate: new Date(),
      },
      include: { payments: true },
    })

    return NextResponse.json(debt, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to create debt' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()

    // Record a debt payment atomically
    if (body?.action === 'PAY') {
      const parsed = payDebtSchema.parse(body)
      const existing = await prisma.debt.findUnique({ where: { id: parsed.id } })
      if (!existing || existing.userId !== userId) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }

      // Reducing-balance (ลดต้นลดดอก) calculation
      const monthlyRate = existing.interestRate / 100 / 12
      const autoInterest = round2(existing.currentBalance * monthlyRate)
      const interestPaid = parsed.applyInterest
        ? round2(Math.min(parsed.amount, parsed.customInterest ?? autoInterest))
        : 0
      const principalPaid = round2(Math.max(0, parsed.amount - interestPaid))
      const nextBalance = round2(Math.max(0, existing.currentBalance - principalPaid))

      const baseNote = parsed.note?.trim() || `ชำระหนี้ ${existing.name}`
      const breakdownNote =
        interestPaid > 0
          ? `${baseNote} [เงินต้น ฿${principalPaid.toLocaleString()} | ดอกเบี้ย ฿${interestPaid.toLocaleString()}]`
          : `${baseNote} [เงินต้น ฿${principalPaid.toLocaleString()}]`

      const updated = await prisma.$transaction(async (tx) => {
        const payment = await tx.debtPayment.create({
          data: {
            debtId: existing.id,
            amount: parsed.amount,
            date: parsed.date,
            note: breakdownNote,
          },
        })

        const debt = await tx.debt.update({
          where: { id: existing.id },
          data: {
            currentBalance: nextBalance,
            asOfDate: parsed.date,
          },
          include: {
            payments: {
              orderBy: { date: 'desc' },
              take: 12,
            },
          },
        })

        if (parsed.logTransaction) {
          await tx.transaction.create({
            data: {
              userId,
              amount: parsed.amount,
              type: 'EXPENSE',
              description: `ชำระหนี้: ${existing.name}`,
              note: breakdownNote,
              date: parsed.date,
              isSettled: true,
              linkedDebtId: existing.id,
              linkedDebtPaymentId: payment.id,
            },
          })
        }

        return { ...debt, lastBreakdown: { interestPaid, principalPaid, nextBalance } }
      })

      return NextResponse.json(updated)
    }

    // Standard debt edit
    const parsed = updateDebtSchema.parse(body)
    const { id, ...fields } = parsed
    const existing = await prisma.debt.findUnique({ where: { id } })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const updated = await prisma.debt.update({
      where: { id },
      data: {
        ...fields,
        asOfDate: new Date(),
      },
      include: {
        payments: {
          orderBy: { date: 'desc' },
          take: 12,
        },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to update debt' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    const kind = searchParams.get('kind')
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    // Delete a single payment entry atomically (restores debt balance + removes linked expense transaction)
    if (kind === 'payment') {
      const payment = await prisma.debtPayment.findUnique({
        where: { id },
        include: { debt: true },
      })
      if (!payment || payment.debt.userId !== userId) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }

      await prisma.$transaction(async (tx) => {
        await tx.transaction.deleteMany({
          where: { userId, linkedDebtPaymentId: payment.id },
        })
        const restoreAmount = parsePrincipalFromNote(payment.note, payment.amount)
        await tx.debt.update({
          where: { id: payment.debtId },
          data: {
            currentBalance: round2(Math.min(payment.debt.totalAmount, payment.debt.currentBalance + restoreAmount)),
            asOfDate: new Date(),
          },
        })
        await tx.debtPayment.delete({ where: { id: payment.id } })
      })

      return NextResponse.json({ success: true })
    }

    await prisma.debt.delete({ where: { id, userId } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete debt' }, { status: 500 })
  }
}
