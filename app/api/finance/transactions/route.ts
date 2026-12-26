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
  invBuy: z
    .object({
      price: z.number().min(0),
      quantity: z.number().positive(),
      fee: z.number().min(0).optional().default(0),
    })
    .optional(),
})

const updateLinkSchema = z.object({
  linkedPotId: z.string().nullable().optional(),
  linkedDebtId: z.string().nullable().optional(),
  linkedInvestmentId: z.string().nullable().optional(),
})

function parseNoteTag(note: string | null | undefined, tag: 'invId' | 'invTx'): string | null {
  if (!note) return null
  const re = new RegExp(`\\[${tag}:([^\\]]+)\\]`)
  const m = note.match(re)
  return m ? m[1].trim() : null
}

function setNoteTag(
  note: string | null | undefined,
  tag: 'invId' | 'invTx',
  value: string | null
): string | null {
  const re = new RegExp(`\\s*\\[${tag}:[^\\]]+\\]`, 'g')
  const cleaned = (note || '').replace(re, '').trim()
  if (!value) return cleaned || null
  return cleaned ? `${cleaned} [${tag}:${value}]` : `[${tag}:${value}]`
}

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

const DEBT_KEYWORD_RE =
  /(สินเชื่อ|สิเนเชื่อ|หนี้|ผ่อน|ชำระหนี้|ค่างวด|งวด|กยศ|ดอกเบี้ย|บัตรเครดิต|กู้|loan|debt|credit|installment)/i
const SAVING_KEYWORD_RE = /(ออม|เงินออม|กระปุก|ฝากเงิน|ฝากเข้า|เงินเก็บ|saving)/i

type SyncDetail = {
  potName?: string
  debtName?: string
  investmentName?: string
  principalPaid?: number
  interestPaid?: number
  nextBalance?: number
}

async function createInvBuyInTx(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  params: {
    investment: {
      id: string
      name: string
      quantity: number
      costBasis: number
      currentPrice: number | null
    }
    amount: number
    date: Date
    description: string | null
    override?: { price: number; quantity: number; fee?: number }
  }
) {
  const { investment, amount, date, description, override } = params
  const avgCost = investment.quantity > 0 ? investment.costBasis / investment.quantity : 0
  const fallbackPrice =
    investment.currentPrice && investment.currentPrice > 0
      ? investment.currentPrice
      : avgCost > 0
      ? avgCost
      : amount

  const unitPrice = override ? override.price : fallbackPrice
  const fee = override ? override.fee ?? 0 : 0
  const qty = override
    ? override.quantity
    : unitPrice > 0
    ? Math.round((amount / unitPrice) * 1_000_000) / 1_000_000
    : 1
  const addedCost = override ? round2(qty * unitPrice + fee) : amount

  const invTx = await tx.investmentTransaction.create({
    data: {
      investmentId: investment.id,
      type: 'BUY',
      quantity: qty,
      price: unitPrice,
      fee,
      date,
      note: `ลงทุนอัตโนมัติจาก: ${description || 'รายรับ-รายจ่าย'}`,
    },
  })

  await tx.investment.update({
    where: { id: investment.id },
    data: {
      quantity: investment.quantity + qty,
      costBasis: round2(investment.costBasis + addedCost),
      ...(override && override.price > 0 ? { currentPrice: override.price } : {}),
    },
  })

  return {
    invTx,
    detail: {
      investmentName: investment.name,
      nextBalance: round2(investment.costBasis + addedCost),
    } satisfies SyncDetail,
  }
}

async function reverseInvTxInTx(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  invTxId: string
) {
  const invTx = await tx.investmentTransaction.findUnique({
    where: { id: invTxId },
    include: { investment: true },
  })
  if (!invTx || invTx.investment.userId !== userId) return null

  const inv = invTx.investment
  let newQuantity = inv.quantity
  let newCostBasis = inv.costBasis
  if (invTx.type === 'BUY') {
    newQuantity = Math.max(0, inv.quantity - invTx.quantity)
    newCostBasis = round2(Math.max(0, inv.costBasis - invTx.quantity * invTx.price - invTx.fee))
  } else {
    newQuantity += invTx.quantity
    newCostBasis = round2(inv.costBasis + invTx.quantity * invTx.price)
  }

  await tx.investment.update({
    where: { id: inv.id },
    data: { quantity: newQuantity, costBasis: newCostBasis },
  })
  await tx.investmentTransaction.delete({ where: { id: invTx.id } })
  return inv.name
}

async function createDebtPaymentInTx(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  params: {
    debt: { id: string; name: string; currentBalance: number; interestRate: number }
    amount: number
    date: Date
    description: string | null
  }
) {
  const { debt, amount, date, description } = params
  const autoInterest = round2(debt.currentBalance * (debt.interestRate / 100 / 12))
  const interestPaid = round2(Math.min(amount, autoInterest))
  const principalPaid = round2(Math.max(0, amount - interestPaid))
  const nextBalance = round2(Math.max(0, debt.currentBalance - principalPaid))
  const baseNote = `ชำระหนี้อัตโนมัติจาก: ${description || 'รายรับ-รายจ่าย'}`
  const breakdownNote =
    interestPaid > 0
      ? `${baseNote} [เงินต้น ฿${principalPaid.toLocaleString()} | ดอกเบี้ย ฿${interestPaid.toLocaleString()}]`
      : `${baseNote} [เงินต้น ฿${principalPaid.toLocaleString()}]`

  const payment = await tx.debtPayment.create({
    data: {
      debtId: debt.id,
      amount,
      date,
      note: breakdownNote,
    },
  })
  await tx.debt.update({
    where: { id: debt.id },
    data: {
      currentBalance: nextBalance,
      asOfDate: date,
    },
  })
  return {
    payment,
    detail: {
      debtName: debt.name,
      principalPaid,
      interestPaid,
      nextBalance,
    } satisfies SyncDetail,
  }
}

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
            const restoreAmount = parsePrincipalFromNote(payment.note, payment.amount)
            await tx.debt.update({
              where: { id: debt.id },
              data: {
                currentBalance: round2(Math.min(debt.totalAmount, debt.currentBalance + restoreAmount)),
                asOfDate: new Date(),
              },
            })
          }
          await tx.debtPayment.delete({ where: { id: payment.id } })
        }
      }

      // Reverse linked InvestmentTransaction if any
      const invTxId = parseNoteTag(existing.note, 'invTx')
      if (invTxId) {
        await reverseInvTxInTx(tx, userId, invTxId)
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
    const existing = await prisma.transaction.findUnique({
      where: { id },
      include: { category: { select: { name: true } } },
    })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Path A: Atomic link / unlink update
    if (
      ('linkedPotId' in updateData ||
        'linkedDebtId' in updateData ||
        'linkedInvestmentId' in updateData) &&
      !('amount' in updateData) &&
      !('isSettled' in updateData)
    ) {
      // Check if existing linked records actually exist (ignore stale/orphaned IDs)
      const existingInvTxTag = parseNoteTag(existing.note, 'invTx')
      const [existingSavingTx, existingDebtPayment, existingInvTx] = await Promise.all([
        existing.linkedSavingTxId
          ? prisma.savingTransaction.findUnique({ where: { id: existing.linkedSavingTxId } })
          : null,
        existing.linkedDebtPaymentId
          ? prisma.debtPayment.findUnique({ where: { id: existing.linkedDebtPaymentId } })
          : null,
        existingInvTxTag
          ? prisma.investmentTransaction.findUnique({ where: { id: existingInvTxTag } })
          : null,
      ])

      if (existing.isSettled && (existingSavingTx || existingDebtPayment || existingInvTx)) {
        return NextResponse.json(
          { error: 'กรุณายกเลิกติ๊ก “รับ/จ่ายแล้ว” ก่อนเปลี่ยนการผูกข้อมูล' },
          { status: 409 }
        )
      }
      const parsedLink = updateLinkSchema.parse(updateData)
      const linkedPotId = parsedLink.linkedPotId || null
      const linkedDebtId = linkedPotId ? null : parsedLink.linkedDebtId || null
      const linkedInvestmentId =
        linkedPotId || linkedDebtId ? null : parsedLink.linkedInvestmentId || null

      // Validate ownership of target pot, debt, or investment
      let targetPot: { id: string; userId: string } | null = null
      let targetDebt: {
        id: string
        userId: string
        name: string
        currentBalance: number
        interestRate: number
      } | null = null
      let targetInvestment: {
        id: string
        userId: string
        name: string
        quantity: number
        costBasis: number
        currentPrice: number | null
      } | null = null

      if (linkedPotId) {
        const pot = await prisma.savingPot.findUnique({ where: { id: linkedPotId } })
        if (!pot || pot.userId !== userId) {
          return NextResponse.json({ error: 'ไม่พบกระปุกเงินออมนี้' }, { status: 404 })
        }
        targetPot = pot
      }
      if (linkedDebtId) {
        const debt = await prisma.debt.findUnique({ where: { id: linkedDebtId } })
        if (!debt || debt.userId !== userId) {
          return NextResponse.json({ error: 'ไม่พบรายการหนี้นี้' }, { status: 404 })
        }
        targetDebt = debt
      }
      if (linkedInvestmentId) {
        const inv = await prisma.investment.findUnique({ where: { id: linkedInvestmentId } })
        if (!inv || inv.userId !== userId) {
          return NextResponse.json({ error: 'ไม่พบสินทรัพย์ลงทุนนี้' }, { status: 404 })
        }
        targetInvestment = inv
      }

      const updated = await prisma.$transaction(async (tx) => {
        let nextSavingTxId = existingSavingTx ? existing.linkedSavingTxId : null
        let nextDebtPaymentId = existingDebtPayment ? existing.linkedDebtPaymentId : null
        let nextNote = setNoteTag(existing.note, 'invId', linkedInvestmentId)
        if (!existingInvTx) {
          nextNote = setNoteTag(nextNote, 'invTx', null)
        }
        let syncAction: 'DEPOSITED' | 'DEBT_PAID' | 'INV_BOUGHT' | null = null
        let syncDetail: SyncDetail | null = null
        let syncReason: string | null = null

        // If the item is already marked settled, sync right away so user doesn't need to uncheck/recheck
        if (existing.isSettled) {
          if (targetPot && !nextSavingTxId) {
            const sTx = await tx.savingTransaction.create({
              data: {
                potId: targetPot.id,
                amount: existing.amount,
                type: 'DEPOSIT',
                date: existing.date,
                note: `ออมอัตโนมัติจาก: ${existing.description || 'รายรับ-รายจ่าย'}`,
              },
            })
            await tx.savingPot.update({
              where: { id: targetPot.id },
              data: { savedAmount: { increment: existing.amount } },
            })
            nextSavingTxId = sTx.id
            syncAction = 'DEPOSITED'
          } else if (targetDebt && !nextDebtPaymentId) {
            if (existing.type !== 'EXPENSE') {
              syncReason = 'รายการนี้ถูกตั้งเป็นรายรับ จึงไม่ได้ตัดยอดหนี้อัตโนมัติ'
            } else {
              const res = await createDebtPaymentInTx(tx, {
                debt: targetDebt,
                amount: existing.amount,
                date: existing.date,
                description: existing.description,
              })
              nextDebtPaymentId = res.payment.id
              syncAction = 'DEBT_PAID'
              syncDetail = res.detail
            }
          } else if (targetInvestment && !existingInvTx) {
            if (existing.type !== 'EXPENSE') {
              syncReason = 'รายการนี้ถูกตั้งเป็นรายรับ จึงไม่ได้บันทึกซื้อลงทุนอัตโนมัติ'
            } else {
              const res = await createInvBuyInTx(tx, {
                investment: targetInvestment,
                amount: existing.amount,
                date: existing.date,
                description: existing.description,
              })
              nextNote = setNoteTag(nextNote, 'invTx', res.invTx.id)
              syncAction = 'INV_BOUGHT'
              syncDetail = res.detail
            }
          }
        }

        const record = await tx.transaction.update({
          where: { id },
          data: {
            linkedPotId,
            linkedDebtId,
            linkedSavingTxId: nextSavingTxId,
            linkedDebtPaymentId: nextDebtPaymentId,
            note: nextNote,
          },
          include: {
            category: true,
            subItems: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
          },
        })
        return { ...record, syncAction, syncDetail, syncReason }
      })
      return NextResponse.json(updated)
    }

    // Path B: Atomic toggle settled status with idempotent Savings / Debt / Investment sync
    if ('isSettled' in updateData && !('amount' in updateData)) {
      const { isSettled, invBuy } = toggleSettledSchema.parse(updateData)

      const updated = await prisma.$transaction(async (tx) => {
        // Verify existing linked records actually exist (auto-heal stale/orphaned IDs)
        const existingInvId = parseNoteTag(existing.note, 'invId')
        const existingInvTxTag = parseNoteTag(existing.note, 'invTx')
        const [existingSavingTx, existingDebtPayment, existingInvTx] = await Promise.all([
          existing.linkedSavingTxId
            ? tx.savingTransaction.findUnique({ where: { id: existing.linkedSavingTxId } })
            : null,
          existing.linkedDebtPaymentId
            ? tx.debtPayment.findUnique({ where: { id: existing.linkedDebtPaymentId } })
            : null,
          existingInvTxTag
            ? tx.investmentTransaction.findUnique({ where: { id: existingInvTxTag } })
            : null,
        ])

        let nextSavingTxId = existingSavingTx ? existing.linkedSavingTxId : null
        let nextDebtPaymentId = existingDebtPayment ? existing.linkedDebtPaymentId : null
        let nextLinkedPotId = existing.linkedPotId
        let nextLinkedDebtId = existing.linkedDebtId
        let nextNote = existingInvTx ? existing.note : setNoteTag(existing.note, 'invTx', null)
        let syncAction:
          | 'DEPOSITED'
          | 'DEPOSIT_REVERSED'
          | 'DEBT_PAID'
          | 'DEBT_REVERSED'
          | 'INV_BOUGHT'
          | 'INV_REVERSED'
          | null = null
        let syncDetail: SyncDetail | null = null
        let syncReason: string | null = null

        if (isSettled && !existing.isSettled) {
          // CHECK ON: apply linked saving deposit, debt payment, or investment buy exactly once
          const labelText = `${existing.description || ''} ${existing.note || ''} ${existing.category?.name || ''}`
          const looksLikeDebt = DEBT_KEYWORD_RE.test(labelText)
          const looksLikeSaving = SAVING_KEYWORD_RE.test(labelText)

          if (existing.linkedPotId && !nextSavingTxId) {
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
              syncDetail = { potName: pot.name, nextBalance: round2(pot.savedAmount + existing.amount) }
            }
          } else if (existingInvId && !existingInvTx && !existing.linkedPotId && !existing.linkedDebtId) {
            if (existing.type !== 'EXPENSE') {
              syncReason = 'รายการนี้ถูกตั้งเป็นรายรับ จึงไม่ได้บันทึกซื้อลงทุนอัตโนมัติ'
            } else {
              const inv = await tx.investment.findUnique({ where: { id: existingInvId } })
              if (inv && inv.userId === userId) {
                const res = await createInvBuyInTx(tx, {
                  investment: inv,
                  amount: existing.amount,
                  date: existing.date,
                  description: existing.description,
                  override: invBuy,
                })
                nextNote = setNoteTag(nextNote, 'invTx', res.invTx.id)
                syncAction = 'INV_BOUGHT'
                syncDetail = res.detail
              } else {
                syncReason = 'ไม่พบสินทรัพย์ลงทุนที่ผูกไว้ (อาจถูกลบไปแล้ว)'
              }
            }
          } else if (!nextDebtPaymentId && !nextSavingTxId && !existingInvTx && !existing.linkedPotId) {
            if (existing.type !== 'EXPENSE') {
              if (existing.linkedDebtId || looksLikeDebt) {
                syncReason = 'รายการนี้ถูกตั้งเป็นรายรับ จึงไม่ได้ตัดยอดหนี้อัตโนมัติ'
              } else if (looksLikeSaving) {
                syncReason = 'รายการนี้ถูกตั้งเป็นรายรับ จึงไม่ได้ฝากเข้ากระปุกออมอัตโนมัติ'
              }
            } else if (existing.linkedDebtId || looksLikeDebt) {
              // Resolve explicit linkedDebtId OR smart auto-match by keyword (loan/สินเชื่อ/หนี้/ผ่อน)
              let targetDebt = existing.linkedDebtId
                ? await tx.debt.findUnique({ where: { id: existing.linkedDebtId } })
                : null

              if (targetDebt && targetDebt.userId !== userId) {
                targetDebt = null
              }

              if (!targetDebt && looksLikeDebt) {
                const activeDebts = await tx.debt.findMany({
                  where: { userId, isActive: true },
                  orderBy: { createdAt: 'desc' },
                })
                if (activeDebts.length === 1) {
                  targetDebt = activeDebts[0]
                } else if (activeDebts.length > 1) {
                  const lowerLabel = labelText.toLowerCase()
                  targetDebt =
                    activeDebts.find((d) => lowerLabel.includes(d.name.toLowerCase())) || null
                  if (!targetDebt) {
                    syncReason = 'พบหนี้หลายรายการ กรุณากดปุ่ม “ผูกออม/หนี้” เพื่อเลือกหนี้ที่ต้องการตัดยอด'
                  }
                } else {
                  syncReason = 'ยังไม่มีรายการหนี้ที่ติดตามในหน้า “หนี้สิน”'
                }
              }

              if (targetDebt) {
                const res = await createDebtPaymentInTx(tx, {
                  debt: targetDebt,
                  amount: existing.amount,
                  date: existing.date,
                  description: existing.description,
                })
                nextLinkedDebtId = targetDebt.id
                nextDebtPaymentId = res.payment.id
                syncAction = 'DEBT_PAID'
                syncDetail = res.detail
              } else if (existing.linkedDebtId && !syncReason) {
                syncReason = 'ไม่พบรายการหนี้ที่ผูกไว้ (อาจถูกลบไปแล้ว)'
              }
            } else if (looksLikeSaving) {
              // Smart auto-match saving pot by keyword (same UX as debt)
              const activePots = await tx.savingPot.findMany({
                where: { userId, isActive: true },
                orderBy: { createdAt: 'desc' },
              })
              let targetPot: (typeof activePots)[number] | null = null
              if (activePots.length === 1) {
                targetPot = activePots[0]
              } else if (activePots.length > 1) {
                const lowerLabel = labelText.toLowerCase()
                targetPot = activePots.find((p) => lowerLabel.includes(p.name.toLowerCase())) || null
                if (!targetPot) {
                  syncReason = 'พบกระปุกออมหลายรายการ กรุณากดปุ่ม “ผูกออม/หนี้” เพื่อเลือกกระปุกที่ต้องการฝาก'
                }
              } else {
                syncReason = 'ยังไม่มีกระปุกเงินออมในหน้า “เงินออม”'
              }

              if (targetPot) {
                const sTx = await tx.savingTransaction.create({
                  data: {
                    potId: targetPot.id,
                    amount: existing.amount,
                    type: 'DEPOSIT',
                    date: existing.date,
                    note: `ออมอัตโนมัติจาก: ${existing.description || 'รายรับ-รายจ่าย'}`,
                  },
                })
                await tx.savingPot.update({
                  where: { id: targetPot.id },
                  data: { savedAmount: { increment: existing.amount } },
                })
                nextLinkedPotId = targetPot.id
                nextSavingTxId = sTx.id
                syncAction = 'DEPOSITED'
                syncDetail = {
                  potName: targetPot.name,
                  nextBalance: round2(targetPot.savedAmount + existing.amount),
                }
              }
            }
          }
        } else if (!isSettled && existing.isSettled) {
          // CHECK OFF (Undo): cleanly reverse linked saving deposit, debt payment, or investment trade
          if (existingSavingTx) {
            const pot = await tx.savingPot.findUnique({ where: { id: existingSavingTx.potId } })
            if (pot && pot.userId === userId) {
              await tx.savingPot.update({
                where: { id: pot.id },
                data: { savedAmount: Math.max(0, pot.savedAmount - existingSavingTx.amount) },
              })
            }
            await tx.savingTransaction.delete({ where: { id: existingSavingTx.id } })
            nextSavingTxId = null
            syncAction = 'DEPOSIT_REVERSED'
          }

          if (existingDebtPayment) {
            const debt = await tx.debt.findUnique({ where: { id: existingDebtPayment.debtId } })
            if (debt && debt.userId === userId) {
              const restoreAmount = parsePrincipalFromNote(
                existingDebtPayment.note,
                existingDebtPayment.amount
              )
              await tx.debt.update({
                where: { id: debt.id },
                data: {
                  currentBalance: round2(
                    Math.min(debt.totalAmount, debt.currentBalance + restoreAmount)
                  ),
                  asOfDate: new Date(),
                },
              })
            }
            await tx.debtPayment.delete({ where: { id: existingDebtPayment.id } })
            nextDebtPaymentId = null
            syncAction = 'DEBT_REVERSED'
          }

          if (existingInvTx) {
            const invName = await reverseInvTxInTx(tx, userId, existingInvTx.id)
            nextNote = setNoteTag(nextNote, 'invTx', null)
            syncAction = 'INV_REVERSED'
            syncDetail = invName ? { investmentName: invName } : null
          }
        }

        const record = await tx.transaction.update({
          where: { id },
          data: {
            isSettled,
            linkedPotId: nextLinkedPotId,
            linkedDebtId: nextLinkedDebtId,
            linkedSavingTxId: nextSavingTxId,
            linkedDebtPaymentId: nextDebtPaymentId,
            note: nextNote,
          },
          include: {
            category: true,
            subItems: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
          },
        })

        return { ...record, syncAction, syncDetail, syncReason }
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
