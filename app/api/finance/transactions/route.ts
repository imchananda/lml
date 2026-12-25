import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { TransactionType } from '@prisma/client'

const transactionSchema = z.object({
  amount: z.number().positive(),
  type: z.nativeEnum(TransactionType),
  description: z.string().optional(),
  note: z.string().optional(),
  date: z.string().transform((str) => new Date(str)),
  categoryId: z.string().optional(),
  isSettled: z.boolean().optional(),
  linkedPotId: z.string().nullable().optional(),
  linkedDebtId: z.string().nullable().optional(),
})

const toggleSettledSchema = z.object({
  isSettled: z.boolean(),
})

const updateLinkSchema = z.object({
  linkedPotId: z.string().nullable().optional(),
  linkedDebtId: z.string().nullable().optional(),
})

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const month = Number(searchParams.get('month')) || new Date().getMonth() + 1
  const year = Number(searchParams.get('year')) || new Date().getFullYear()
  const categoryId = searchParams.get('categoryId')

  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) },
        ...(categoryId ? { categoryId } : {}),
      },
      include: {
        category: true,
        subItems: {
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
      },
      orderBy: { date: 'desc' },
    })
    return NextResponse.json(transactions)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const parsed = transactionSchema.parse(body)

    const linkedPotId = parsed.linkedPotId || null
    const linkedDebtId = linkedPotId ? null : parsed.linkedDebtId || null

    const transaction = await prisma.transaction.create({
      data: {
        amount: parsed.amount,
        type: parsed.type,
        description: parsed.description,
        note: parsed.note,
        date: parsed.date,
        categoryId: parsed.categoryId,
        isSettled: parsed.isSettled ?? false,
        linkedPotId,
        linkedDebtId,
        userId,
      },
    })
    return NextResponse.json(transaction, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: 'Failed to create transaction' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    const existing = await prisma.transaction.findUnique({ where: { id } })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    await prisma.$transaction(async (tx) => {
      // Reverse linked SavingPot deposit if any
      if (existing.linkedSavingTxId) {
        const savingTx = await tx.savingTransaction.findUnique({
          where: { id: existing.linkedSavingTxId },
        })
        if (savingTx) {
          const pot = await tx.savingPot.findUnique({ where: { id: savingTx.potId } })
          if (pot && pot.userId === userId) {
            await tx.savingPot.update({
              where: { id: pot.id },
              data: { savedAmount: Math.max(0, pot.savedAmount - savingTx.amount) },
            })
          }
          await tx.savingTransaction.delete({ where: { id: savingTx.id } })
        }
      }

      // Reverse linked DebtPayment if any
      if (existing.linkedDebtPaymentId) {
        const payment = await tx.debtPayment.findUnique({
          where: { id: existing.linkedDebtPaymentId },
        })
        if (payment) {
          const debt = await tx.debt.findUnique({ where: { id: payment.debtId } })
          if (debt && debt.userId === userId) {
            await tx.debt.update({
              where: { id: debt.id },
              data: {
                currentBalance: Math.min(debt.totalAmount, debt.currentBalance + payment.amount),
                asOfDate: new Date(),
              },
            })
          }
          await tx.debtPayment.delete({ where: { id: payment.id } })
        }
      }

      await tx.transaction.delete({ where: { id } })
    })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete transaction' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json()
    const { id, ...updateData } = body
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    // Verify ownership
    const existing = await prisma.transaction.findUnique({ where: { id } })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Path A: Atomic link / unlink update (only allowed when not currently settled)
    if (
      ('linkedPotId' in updateData || 'linkedDebtId' in updateData) &&
      !('amount' in updateData) &&
      !('isSettled' in updateData)
    ) {
      if (existing.isSettled && (existing.linkedSavingTxId || existing.linkedDebtPaymentId)) {
        return NextResponse.json(
          { error: 'กรุณายกเลิกติ๊ก “รับ/จ่ายแล้ว” ก่อนเปลี่ยนการผูกข้อมูล' },
          { status: 409 }
        )
      }
      const parsedLink = updateLinkSchema.parse(updateData)
      const linkedPotId = parsedLink.linkedPotId || null
      const linkedDebtId = linkedPotId ? null : parsedLink.linkedDebtId || null

      // Validate ownership of target pot or debt
      if (linkedPotId) {
        const pot = await prisma.savingPot.findUnique({ where: { id: linkedPotId } })
        if (!pot || pot.userId !== userId) {
          return NextResponse.json({ error: 'ไม่พบกระปุกเงินออมนี้' }, { status: 404 })
        }
      }
      if (linkedDebtId) {
        const debt = await prisma.debt.findUnique({ where: { id: linkedDebtId } })
        if (!debt || debt.userId !== userId) {
          return NextResponse.json({ error: 'ไม่พบรายการหนี้นี้' }, { status: 404 })
        }
      }

      const updated = await prisma.transaction.update({
        where: { id },
        data: { linkedPotId, linkedDebtId },
        include: {
          category: true,
          subItems: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
        },
      })
      return NextResponse.json(updated)
    }

    // Path B: Atomic toggle settled status with idempotent Savings / Debt sync
    if (Object.keys(updateData).length === 1 && 'isSettled' in updateData) {
      const { isSettled } = toggleSettledSchema.parse(updateData)

      const updated = await prisma.$transaction(async (tx) => {
        let nextSavingTxId = existing.linkedSavingTxId
        let nextDebtPaymentId = existing.linkedDebtPaymentId
        let syncAction: 'DEPOSITED' | 'DEPOSIT_REVERSED' | 'DEBT_PAID' | 'DEBT_REVERSED' | null = null

        if (isSettled && !existing.isSettled) {
          // CHECK ON: apply linked saving deposit or debt payment exactly once
          if (existing.linkedPotId && !existing.linkedSavingTxId) {
            const pot = await tx.savingPot.findUnique({ where: { id: existing.linkedPotId } })
            if (pot && pot.userId === userId) {
              const sTx = await tx.savingTransaction.create({
                data: {
                  potId: pot.id,
                  amount: existing.amount,
                  type: 'DEPOSIT',
                  date: existing.date,
                  note: `ออมอัตโนมัติจาก: ${existing.description || 'รายรับ-รายจ่าย'}`,
                },
              })
              await tx.savingPot.update({
                where: { id: pot.id },
                data: { savedAmount: { increment: existing.amount } },
              })
              nextSavingTxId = sTx.id
              syncAction = 'DEPOSITED'
            }
          } else if (existing.linkedDebtId && !existing.linkedDebtPaymentId) {
            const debt = await tx.debt.findUnique({ where: { id: existing.linkedDebtId } })
            if (debt && debt.userId === userId) {
              const payment = await tx.debtPayment.create({
                data: {
                  debtId: debt.id,
                  amount: existing.amount,
                  date: existing.date,
                  note: `ชำระหนี้อัตโนมัติจาก: ${existing.description || 'รายรับ-รายจ่าย'}`,
                },
              })
              await tx.debt.update({
                where: { id: debt.id },
                data: {
                  currentBalance: Math.max(0, debt.currentBalance - existing.amount),
                  asOfDate: existing.date,
                },
              })
              nextDebtPaymentId = payment.id
              syncAction = 'DEBT_PAID'
            }
          }
        } else if (!isSettled && existing.isSettled) {
          // CHECK OFF (Undo): cleanly reverse linked saving deposit or debt payment
          if (existing.linkedSavingTxId) {
            const sTx = await tx.savingTransaction.findUnique({
              where: { id: existing.linkedSavingTxId },
            })
            if (sTx) {
              const pot = await tx.savingPot.findUnique({ where: { id: sTx.potId } })
              if (pot && pot.userId === userId) {
                await tx.savingPot.update({
                  where: { id: pot.id },
                  data: { savedAmount: Math.max(0, pot.savedAmount - sTx.amount) },
                })
              }
              await tx.savingTransaction.delete({ where: { id: sTx.id } })
              nextSavingTxId = null
              syncAction = 'DEPOSIT_REVERSED'
            }
          }

          if (existing.linkedDebtPaymentId) {
            const payment = await tx.debtPayment.findUnique({
              where: { id: existing.linkedDebtPaymentId },
            })
            if (payment) {
              const debt = await tx.debt.findUnique({ where: { id: payment.debtId } })
              if (debt && debt.userId === userId) {
                await tx.debt.update({
                  where: { id: debt.id },
                  data: {
                    currentBalance: Math.min(debt.totalAmount, debt.currentBalance + payment.amount),
                    asOfDate: new Date(),
                  },
                })
              }
              await tx.debtPayment.delete({ where: { id: payment.id } })
              nextDebtPaymentId = null
              syncAction = 'DEBT_REVERSED'
            }
          }
        }

        const record = await tx.transaction.update({
          where: { id },
          data: {
            isSettled,
            linkedSavingTxId: nextSavingTxId,
            linkedDebtPaymentId: nextDebtPaymentId,
          },
          include: {
            category: true,
            subItems: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
          },
        })

        return { ...record, syncAction }
      })

      return NextResponse.json(updated)
    }

    // Path C: Standard transaction field edit
    const parsedData = transactionSchema.parse(updateData)
    const transaction = await prisma.transaction.update({
      where: { id },
      data: parsedData,
      include: {
        category: true,
        subItems: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
      },
    })
    return NextResponse.json(transaction)
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues }, { status: 400 })
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 })
  }
}
