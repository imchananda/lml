import { prisma } from '@/lib/prisma'
import { getCurrentUserId } from '@/lib/auth-helper'
import yahooFinance from 'yahoo-finance2'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    // ดึงเฉพาะรายการลงทุนที่มี Ticker ระบุไว้
    const investments = await prisma.investment.findMany({
      where: { 
        userId,
        ticker: { not: null, notIn: [''] }
      }
    })

    if (investments.length === 0) {
      return NextResponse.json({ message: 'No investments with tickers found', updated: 0 })
    }

    let updatedCount = 0
    let usdToThb: number | null = null

    // Fetch live USD/THB rate once if needed
    const getUsdToThb = async (): Promise<number | null> => {
      if (usdToThb !== null) return usdToThb
      try {
        const fx = (await yahooFinance.quote('THB=X')) as any
        if (fx?.regularMarketPrice && fx.regularMarketPrice > 0) {
          usdToThb = Number(fx.regularMarketPrice)
          return usdToThb
        }
      } catch (e: any) {
        console.warn('Failed to fetch THB=X rate:', e?.message)
      }
      return null
    }

    const updatedItems: string[] = []

    // อัปเดตราคาทีละตัว (ป้องกัน Rate Limit)
    for (const inv of investments) {
      try {
        if (!inv.ticker) continue

        const ticker = inv.ticker.trim().toUpperCase()
        const quote = (await yahooFinance.quote(ticker)) as any
        let currentPrice = Number(quote?.regularMarketPrice)
        const quoteCurrency = String(quote?.currency || '').toUpperCase()

        if (!currentPrice || currentPrice <= 0) continue

        let converted = false
        if (quoteCurrency === 'USD' && (inv.currency || 'THB').toUpperCase() === 'THB') {
          const rate = await getUsdToThb()
          if (rate && rate > 0) {
            currentPrice = Math.round(currentPrice * rate * 100) / 100
            converted = true
          }
        } else {
          currentPrice = Math.round(currentPrice * 1000) / 1000
        }

        await prisma.investment.update({
          where: { id: inv.id },
          data: { currentPrice },
        })
        updatedCount++
        updatedItems.push(`${ticker}${converted ? ' (USD→THB)' : ''}`)
      } catch (err: any) {
        console.warn(`Failed to fetch quote for ${inv.ticker}: ${err.message}`)
      }
    }

    return NextResponse.json({
      success: true,
      updated: updatedCount,
      usdToThb: usdToThb ? Math.round(usdToThb * 100) / 100 : null,
      items: updatedItems,
    })
  } catch (error: any) {
    console.error('Market sync error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
