"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { TrendingUp, BarChart4, Bitcoin, Plus, Loader2, RefreshCw, ArrowUpRight, ArrowDownRight, Edit2, Trash2, LineChart, Coins, Building, FileText, Target, PieChart, Calculator, ChevronDown } from "lucide-react"
import { PortfolioTreemap } from "@/components/charts/PortfolioTreemap"
import { PortfolioRebalancingAlert } from "@/components/PortfolioRebalancingAlert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from "recharts"

type AssetType = 'STOCK' | 'ETF' | 'MUTUAL_FUND' | 'GOLD' | 'CRYPTO' | 'BOND' | 'REAL_ESTATE' | 'OTHER'

type InvestmentTransaction = { id: string; type: 'BUY' | 'SELL'; quantity: number; price: number; fee: number; date: string; note: string }

type Investment = {
  id: string; name: string; ticker: string | null; assetType: AssetType
  quantity: number; costBasis: number; currentPrice: number | null
  currency: string; notes: string | null
  transactions: InvestmentTransaction[]
}

const assetIcons: Record<AssetType, any> = {
  STOCK: BarChart4, ETF: LineChart, MUTUAL_FUND: TrendingUp,
  GOLD: Coins, CRYPTO: Bitcoin, BOND: FileText,
  REAL_ESTATE: Building, OTHER: Target
}

const assetColors: Record<AssetType, string> = {
  STOCK: '#3b82f6', ETF: '#10b981', MUTUAL_FUND: '#8b5cf6',
  GOLD: '#f59e0b', CRYPTO: '#f97316', BOND: '#14b8a6',
  REAL_ESTATE: '#6366f1', OTHER: '#64748b'
}

const assetTypeLabels: Record<AssetType, string> = {
  STOCK: 'หุ้น (Stock)',
  ETF: 'กองทุนดัชนี (ETF)',
  MUTUAL_FUND: 'กองทุนรวม',
  GOLD: 'ทองคำ',
  CRYPTO: 'คริปโท',
  BOND: 'พันธบัตร/หุ้นกู้',
  REAL_ESTATE: 'อสังหาริมทรัพย์',
  OTHER: 'อื่นๆ',
}

export default function InvestmentsPage() {
  const [assets, setAssets] = useState<Investment[]>([])
  const [loading, setLoading] = useState(true)
  const [formLoading, setFormLoading] = useState(false)
  
  // Dialog States
  const [openNew, setOpenNew] = useState(false)
  const [editAsset, setEditAsset] = useState<Investment | null>(null)
  
  // Action States
  const [activeAsset, setActiveAsset] = useState<Investment | null>(null)
  const [actionType, setActionType] = useState<'BUY' | 'SELL' | 'UPDATE_PRICE' | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [logTransaction, setLogTransaction] = useState(true)
  const [priceMode, setPriceMode] = useState<'UNIT' | 'TOTAL'>('UNIT')
  const [showAllocation, setShowAllocation] = useState(false)
  const [showDca, setShowDca] = useState(false)
  
  // Drill-down State
  const [drillDownAsset, setDrillDownAsset] = useState<Investment | null>(null)

  // DCA Planner State
  const [dcaMonthly, setDcaMonthly] = useState(5000)
  const [dcaYears, setDcaYears] = useState(10)
  const [dcaReturn, setDcaReturn] = useState(8)

  // DCA compound interest calculation: FV = PMT × ((1+r)^n − 1) / r
  const dcaProjection = useMemo(() => {
    const r = dcaReturn / 100 / 12
    return Array.from({ length: dcaYears }, (_, i) => {
      const n = (i + 1) * 12
      const fv = r === 0
        ? dcaMonthly * n
        : dcaMonthly * ((Math.pow(1 + r, n) - 1) / r)
      const invested = dcaMonthly * n
      return {
        year: `ปีที่ ${i + 1}`,
        มูลค่าพอร์ต: Math.round(fv),
        เงินลงทุนสะสม: Math.round(invested),
        กำไรสะสม: Math.round(fv - invested),
      }
    })
  }, [dcaMonthly, dcaYears, dcaReturn])

  const dcaFinal = dcaProjection[dcaProjection.length - 1]

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/finance/investments', { cache: 'no-store' })
      if (res.ok) setAssets(await res.json())
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const handleSyncPrices = async () => {
    setSyncing(true)
    const toastId = toast.loading('กำลังอัปเดตราคาล่าสุดจากตลาดโลก (Market Data Sync)...')
    try {
      const res = await fetch('/api/finance/investments/sync', { method: 'POST' })
      const resData = await res.json()
      if (res.ok) {
        const fxNote = resData.usdToThb ? ` (อัตรา ฿${resData.usdToThb}/USD)` : ''
        toast.success(`อัปเดตราคาสำเร็จ ${resData.updated} รายการ${fxNote}`, { id: toastId })
        fetchData()
      } else {
        throw new Error(resData.error || 'Failed')
      }
    } catch (e: any) {
      toast.error(`อัปเดตราคาไม่สำเร็จ: ${e.message}`, { id: toastId })
    }
    setSyncing(false)
  }

  const totalValue = assets.reduce((s, a) => s + ((a.currentPrice || (a.quantity > 0 ? a.costBasis/a.quantity : 0)) * a.quantity), 0)
  const totalCost = assets.reduce((s, a) => s + a.costBasis, 0)
  const totalPL = totalValue - totalCost
  const totalPLPct = totalCost > 0 ? (totalPL / totalCost) * 100 : 0
  const isTotalPositive = totalPL >= 0

  const currentAllocationRecord = useMemo(() => {
    const alloc: Record<string, number> = {}
    if (totalValue === 0) return alloc;
    assets.forEach(asset => {
      const avgCost = asset.quantity > 0 ? asset.costBasis / asset.quantity : 0
      const currentPrice = asset.currentPrice || avgCost
      const val = currentPrice * asset.quantity
      if (!alloc[asset.assetType]) alloc[asset.assetType] = 0
      alloc[asset.assetType] += (val / totalValue) * 100
    })
    return alloc
  }, [assets, totalValue])

  const handleAssetSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormLoading(true)
    const fd = new FormData(e.currentTarget)
    
    try {
      const payload = {
        id: editAsset?.id,
        name: fd.get('name'),
        ticker: fd.get('ticker') || null,
        assetType: fd.get('assetType'),
        quantity: Number(fd.get('quantity')),
        costBasis: Number(fd.get('costBasis')),
        currentPrice: fd.get('currentPrice') ? Number(fd.get('currentPrice')) : null,
      }
      
      const res = await fetch('/api/finance/investments', {
        method: editAsset ? 'PATCH' : 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error()
      
      toast.success(editAsset ? 'อัปเดตสินทรัพย์สำเร็จ!' : 'เพิ่มสินทรัพย์ใหม่สำเร็จ!')
      setOpenNew(false)
      setEditAsset(null)
      fetchData()
    } catch { toast.error('เกิดข้อผิดพลาดในการบันทึกสินทรัพย์') }
    setFormLoading(false)
  }

  const handleDeleteAsset = async (id: string) => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการลบสินทรัพย์นี้? (ประวัติการซื้อขายทั้งหมดจะถูกลบไปด้วย)')) return
    try {
      const res = await fetch(`/api/finance/investments?id=${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      toast.success('ลบสินทรัพย์สำเร็จ')
      fetchData()
    } catch { toast.error('ลบสินทรัพย์ไม่สำเร็จ') }
  }

  const handleActionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activeAsset || !actionType) return
    setFormLoading(true)
    const fd = new FormData(e.currentTarget)
    
    try {
      if (actionType === 'UPDATE_PRICE') {
        const inputVal = Number(fd.get('price'))
        const nextUnitPrice =
          priceMode === 'TOTAL'
            ? activeAsset.quantity > 0
              ? inputVal / activeAsset.quantity
              : inputVal
            : inputVal
        const payload = { ...activeAsset, currentPrice: nextUnitPrice }
        const res = await fetch('/api/finance/investments', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error()
        toast.success(priceMode === 'TOTAL' ? 'อัปเดตมูลค่ารวมปัจจุบันสำเร็จ!' : 'อัปเดตราคาตลาดสำเร็จ!')
      } else {
        const payload = {
          investmentId: activeAsset.id,
          type: actionType,
          quantity: Number(fd.get('quantity')),
          price: Number(fd.get('price')),
          fee: Number(fd.get('fee') || 0),
          date: new Date(fd.get('date') as string).toISOString(),
          note: fd.get('note'),
          logTransaction,
        }
        const res = await fetch('/api/finance/investments/transactions', {
          method: 'POST', 
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.error || 'Failed')
        }
        toast.success(actionType === 'BUY' ? 'บันทึกการซื้อสำเร็จ!' : 'บันทึกการขายสำเร็จ!')
      }
      
      setActiveAsset(null)
      setActionType(null)
      setLogTransaction(true)
      setPriceMode('UNIT')
      
      fetchData().then(() => {
        if (drillDownAsset) {
           fetch('/api/finance/investments', { cache: 'no-store' }).then(r => r.json()).then(data => {
              const updated = data.find((a: any) => a.id === drillDownAsset.id)
              if (updated) setDrillDownAsset(updated)
           })
        }
      })
    } catch (error: any) { 
      toast.error(error.message || 'เกิดข้อผิดพลาดในการทำรายการ') 
    }
    setFormLoading(false)
  }

  const handleDeleteTx = async (txId: string) => {
    if (!confirm('ยืนยันลบประวัติการเทรดนี้? (ระบบจะกู้คืนจำนวนหน่วยและต้นทุนให้อัตโนมัติ)')) return
    try {
      const res = await fetch(`/api/finance/investments/transactions?id=${txId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      toast.success('ลบรายการสำเร็จ')
      fetchData().then(() => {
        if (drillDownAsset) {
           fetch('/api/finance/investments').then(r => r.json()).then(data => {
              const updated = data.find((a: any) => a.id === drillDownAsset.id)
              if (updated) setDrillDownAsset(updated)
           })
        }
      })
    } catch { toast.error('ลบรายการไม่สำเร็จ') }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 animate-in fade-in duration-300 pb-20">
      {/* Compact Header (1 row on mobile) */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 truncate text-lg font-bold tracking-tight text-foreground sm:gap-2 sm:text-2xl">
            <TrendingUp className="h-5 w-5 shrink-0 text-blue-500 sm:h-6 sm:w-6" />
            <span className="truncate">การลงทุน</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            ติดตามพอร์ตการลงทุนและกำไร/ขาดทุนแบบรวมศูนย์
          </p>
        </div>
        
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            aria-label="Sync ราคาล่าสุด"
            title="Sync ราคาล่าสุดจากตลาด"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            onClick={handleSyncPrices}
            disabled={syncing}
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-1.5 hidden sm:inline">Sync ราคาล่าสุด</span>
          </Button>
          <Dialog open={openNew} onOpenChange={(val) => { setOpenNew(val); if (!val) setEditAsset(null); }}>
            <DialogTrigger
              render={<Button size="sm" className="h-9 bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 sm:text-sm" />}
            >
              <Plus className="mr-1 h-4 w-4" />
              <span className="sm:hidden">เพิ่ม</span>
              <span className="hidden sm:inline">เพิ่มสินทรัพย์</span>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
              <DialogHeader>
                <DialogTitle>{editAsset ? 'แก้ไขสินทรัพย์' : 'เพิ่มสินทรัพย์ใหม่'}</DialogTitle>
                <DialogDescription>ตั้งค่าข้อมูลเริ่มต้นของสินทรัพย์ที่คุณถืออยู่</DialogDescription>
              </DialogHeader>
              <form key={editAsset?.id ?? "new"} onSubmit={handleAssetSubmit} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>ชื่อสินทรัพย์</Label>
                    <Input name="name" required defaultValue={editAsset?.name || ""} placeholder="เช่น PTT, กบข., S&P500" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>ตัวย่อ / Ticker</Label>
                    <Input name="ticker" defaultValue={editAsset?.ticker || ""} placeholder="เช่น PTT.BK, BTC-USD" />
                  </div>
                </div>
                <p className="-mt-2 text-[11px] text-muted-foreground">
                  หุ้นไทยใส่ <code className="font-mono">.BK</code> เพื่อดึงราคาอัตโนมัติ (เช่น <code className="font-mono">PTT.BK</code>) · เว้นว่างได้สำหรับ กบข./PVD/กองทุนไทย
                </p>
                
                <div className="space-y-1.5">
                  <Label htmlFor="inv-asset-type">ประเภทสินทรัพย์</Label>
                  <select
                    id="inv-asset-type"
                    name="assetType"
                    defaultValue={editAsset?.assetType || 'STOCK'}
                    className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    <option value="STOCK">หุ้น (Stock)</option>
                    <option value="ETF">กองทุนรวมดัชนี (ETF)</option>
                    <option value="MUTUAL_FUND">กองทุนรวม (Mutual Fund)</option>
                    <option value="CRYPTO">คริปโทเคอร์เรนซี (Crypto)</option>
                    <option value="GOLD">ทองคำ (Gold)</option>
                    <option value="REAL_ESTATE">อสังหาริมทรัพย์ (Real Estate)</option>
                    <option value="BOND">พันธบัตร/หุ้นกู้ (Bond)</option>
                    <option value="OTHER">อื่นๆ (Other)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>จำนวนหน่วย</Label>
                    <Input name="quantity" type="number" step="any" required defaultValue={editAsset?.quantity ?? 1} min="0" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>ต้นทุนรวม (฿)</Label>
                    <Input name="costBasis" type="number" step="any" required defaultValue={editAsset?.costBasis ?? ""} min="0" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>ราคาตลาดต่อหน่วย (฿)</Label>
                  <Input name="currentPrice" type="number" step="any" defaultValue={editAsset?.currentPrice ?? ""} min="0" placeholder="เว้นว่างได้ (ใช้ทุนเฉลี่ยแทน)" />
                </div>

                <Button type="submit" disabled={formLoading} className="w-full bg-blue-600 hover:bg-blue-700 text-white h-11 rounded-xl shadow-md">
                  {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editAsset ? 'อัปเดตข้อมูล' : 'บันทึกสินทรัพย์'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-blue-500" /></div>
      ) : (
        <>
          {assets.length > 0 && (
            <Card className="glass-card border-blue-500/20 bg-gradient-to-br from-blue-500/5 to-indigo-500/5 shadow-sm">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-blue-700 dark:text-blue-400">มูลค่าพอร์ตรวม</p>
                    <div className="text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
                      ฿{totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <p className="text-[11px] text-muted-foreground">ต้นทุนรวม</p>
                      <p className="text-sm font-semibold tabular-nums">
                        ฿{totalCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">กำไร/ขาดทุนรวม</p>
                      <div className="flex items-center justify-end gap-1.5">
                        <span className={cn("text-sm font-bold tabular-nums", isTotalPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                          {isTotalPositive ? '+' : ''}฿{totalPL.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </span>
                        <span className={cn("inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums", isTotalPositive ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>
                          {isTotalPositive ? '+' : ''}{totalPLPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {assets.length === 0 ? (
            <div className="text-center text-muted-foreground py-16 flex flex-col items-center">
              <TrendingUp className="h-16 w-16 text-muted-foreground/50 mb-4" />
              <p>คุณยังไม่มีข้อมูลการลงทุนในพอร์ต เพิ่มสินทรัพย์แรกของคุณเลย!</p>
              <Button className="mt-4 bg-blue-600 text-white" onClick={() => setOpenNew(true)}>
                <Plus className="mr-2 h-4 w-4" /> เพิ่มสินทรัพย์
              </Button>
            </div>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {assets.map((asset) => {
                const avgCost = asset.quantity > 0 ? asset.costBasis / asset.quantity : 0
                const currentPrice = asset.currentPrice || avgCost
                const marketVal = currentPrice * asset.quantity
                const pl = marketVal - asset.costBasis
                const plPct = asset.costBasis > 0 ? (pl / asset.costBasis) * 100 : 0
                const isPositive = pl >= 0
                
                const Icon = assetIcons[asset.assetType] || TrendingUp
                const colorCode = assetColors[asset.assetType] || '#64748b'

                return (
                  <Card key={asset.id} className="glass-card shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: colorCode }} />
                    <CardContent className="px-3.5 py-2.5 pl-4 space-y-2">
                      {/* Row 1: Icon + Name + Market Value & P/L */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDrillDownAsset(asset)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                            style={{ backgroundColor: colorCode + '20', color: colorCode }}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold leading-tight text-foreground">
                              {asset.name}
                            </p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {asset.ticker ? `${asset.ticker} · ` : ''}{assetTypeLabels[asset.assetType] ?? asset.assetType}
                            </p>
                          </div>
                        </button>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold tabular-nums leading-tight text-foreground">
                            ฿{marketVal.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                          <p className={cn("text-[10px] font-semibold tabular-nums", isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            {isPositive ? '+' : ''}฿{pl.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({isPositive ? '+' : ''}{plPct.toFixed(2)}%)
                          </p>
                        </div>
                      </div>

                      {/* Row 2: Compact holdings/cost (hide fractional units for GPF/PVD balance assets) */}
                      <div className="flex items-center justify-between gap-2 border-t border-border/40 pt-2">
                        {/(กบข|gpf|pvd|สำรองเลี้ยงชีพ)/i.test(`${asset.name} ${asset.ticker || ''}`) ? (
                          <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                            เงินต้น ฿{asset.costBasis.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                        ) : (
                          <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                            {asset.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 })} หน่วย · ทุน ฿{avgCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                        )}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setActiveAsset(asset); setActionType('BUY'); setLogTransaction(true); }}
                            className="rounded-md bg-emerald-500/12 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            ซื้อ
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActiveAsset(asset); setActionType('SELL'); setLogTransaction(true); }}
                            className="rounded-md bg-rose-500/12 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            ขาย
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActiveAsset(asset); setActionType('UPDATE_PRICE'); setPriceMode('UNIT'); }}
                            className="rounded-md bg-muted px-2 py-1 text-[10px] font-semibold text-foreground transition hover:bg-muted/80"
                          >
                            ราคา
                          </button>
                          <button
                            type="button"
                            aria-label="แก้ไข"
                            onClick={() => { setEditAsset(asset); setOpenNew(true); }}
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-amber-500"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="ลบ"
                            onClick={() => handleDeleteAsset(asset.id)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}

          {/* Collapsible Asset Allocation & Rebalancing */}
          {assets.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card/90 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAllocation((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-foreground transition hover:bg-muted/40"
              >
                <span className="flex items-center gap-2">
                  <PieChart className="h-4 w-4 text-indigo-500" />
                  สัดส่วนสินทรัพย์ &amp; Rebalancing
                </span>
                <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", showAllocation && "rotate-180")} />
              </button>
              {showAllocation && (
                <div className="space-y-4 border-t border-border/50 p-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <PortfolioTreemap data={assets} />
                    </div>
                    <div className="space-y-3 overflow-y-auto max-h-[320px] pr-1">
                      {Object.entries(
                        assets.reduce((acc, asset) => {
                          const avgCost = asset.quantity > 0 ? asset.costBasis / asset.quantity : 0
                          const currentPrice = asset.currentPrice || avgCost
                          const val = currentPrice * asset.quantity
                          if (!acc[asset.assetType]) acc[asset.assetType] = 0
                          acc[asset.assetType] += val
                          return acc
                        }, {} as Record<string, number>)
                      )
                      .sort(([, a], [, b]) => b - a)
                      .map(([type, value]) => {
                        const pct = totalValue > 0 ? (value / totalValue) * 100 : 0
                        const color = assetColors[type as AssetType] || '#64748b'
                        return (
                          <div key={type} className="space-y-1">
                            <div className="flex justify-between items-center text-xs">
                              <div className="flex items-center gap-2 font-medium">
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                                {assetTypeLabels[type as AssetType] ?? type}
                              </div>
                              <span className="font-bold tabular-nums">฿{value.toLocaleString(undefined, {maximumFractionDigits: 0})}</span>
                            </div>
                            <div className="flex justify-between items-center text-[11px]">
                              <div className="h-1.5 flex-1 mr-2 overflow-hidden rounded-full bg-secondary">
                                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                              </div>
                              <span className="text-muted-foreground tabular-nums w-9 text-right">{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <PortfolioRebalancingAlert currentAllocation={currentAllocationRecord} />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ─── Collapsible DCA Planner Section ─────────────────────────────── */}
      <Card className="glass-card shadow-sm border-violet-500/20 bg-gradient-to-br from-violet-500/5 to-indigo-500/5 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDca((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-foreground transition hover:bg-muted/30"
        >
          <span className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-violet-500" />
            จำลองลงทุนสม่ำเสมอ (DCA Planner)
          </span>
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", showDca && "rotate-180")} />
        </button>
        {showDca && (
        <CardContent className="space-y-5 border-t border-border/50 pt-4">
          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">💰 ลงทุนต่อเดือน (฿)</Label>
              <Input
                id="dca-monthly"
                type="number" min={100} step={500}
                value={dcaMonthly}
                onChange={e => setDcaMonthly(Number(e.target.value))}
                className="text-lg font-bold h-12"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">📅 ระยะเวลา (ปี)</Label>
              <Input
                id="dca-years"
                type="number" min={1} max={50} step={1}
                value={dcaYears}
                onChange={e => setDcaYears(Number(e.target.value))}
                className="text-lg font-bold h-12"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">📈 ผลตอบแทนต่อปี (%)</Label>
              <Input
                id="dca-return"
                type="number" min={0} max={50} step={0.001}
                value={dcaReturn}
                onChange={e => setDcaReturn(Number(e.target.value))}
                className="text-lg font-bold h-12"
              />
              <p className="text-xs text-muted-foreground">เช่น SET ระยะยาว ~7-10% / S&P500 ~10%</p>
            </div>
          </div>

          {/* Result Summary Cards */}
          {dcaFinal && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-violet-500/10 border border-violet-500/20 text-center">
                <p className="text-xs text-muted-foreground mb-1">มูลค่าพอร์ตสุดท้าย</p>
                <p className="text-2xl font-black text-violet-600 dark:text-violet-400">
                  ฿{dcaFinal["มูลค่าพอร์ต"].toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-center">
                <p className="text-xs text-muted-foreground mb-1">เงินลงทุนสะสม</p>
                <p className="text-2xl font-black text-blue-600 dark:text-blue-400">
                  ฿{dcaFinal["เงินลงทุนสะสม"].toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                <p className="text-xs text-muted-foreground mb-1">กำไรสะสม (ดอกทบต้น)</p>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  +฿{dcaFinal["กำไรสะสม"].toLocaleString()}
                </p>
                <p className="text-xs text-emerald-500 mt-1">
                  × {dcaFinal["เงินลงทุนสะสม"] > 0 ? (dcaFinal["มูลค่าพอร์ต"] / dcaFinal["เงินลงทุนสะสม"]).toFixed(2) : '—'} เท่า
                </p>
              </div>
            </div>
          )}

          {/* Chart */}
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dcaProjection} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradPortfolio" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="gradInvested" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
                <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}
                  tickFormatter={v => v >= 1_000_000 ? `฿${(v/1_000_000).toFixed(1)}M` : `฿${(v/1000).toFixed(0)}k`}
                />
                <RechartsTooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15,15,20,0.9)', color: '#fff' }}
                  formatter={(value: any, name: any) => [`฿${Number(value).toLocaleString()}`, name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                <Area type="monotone" dataKey="มูลค่าพอร์ต" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#gradPortfolio)" />
                <Area type="monotone" dataKey="เงินลงทุนสะสม" stroke="#3b82f6" strokeWidth={2} strokeDasharray="5 3" fill="url(#gradInvested)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
        )}
      </Card>

      {/* Action Dialog (BUY/SELL/UPDATE) */}
      <Dialog open={!!activeAsset && !!actionType} onOpenChange={(val) => { if (!val) { setActiveAsset(null); setActionType(null); } }}>
        <DialogContent className="sm:max-w-[425px] glass-card border-border/60">
          <DialogHeader>
            <DialogTitle className={`flex items-center gap-2 
              ${actionType === 'BUY' ? 'text-emerald-500' : actionType === 'SELL' ? 'text-rose-500' : 'text-blue-500'}`}>
              {actionType === 'BUY' ? <ArrowUpRight className="h-5 w-5" /> : actionType === 'SELL' ? <ArrowDownRight className="h-5 w-5" /> : <RefreshCw className="h-5 w-5" />}
              {actionType === 'BUY' ? 'ซื้อเพิ่ม' : actionType === 'SELL' ? 'ขายออก' : 'อัปเดตราคา/มูลค่าปัจจุบัน'}
            </DialogTitle>
            <DialogDescription>
              {activeAsset?.name}{activeAsset?.ticker ? ` (${activeAsset.ticker})` : ''}
            </DialogDescription>
          </DialogHeader>
          <form key={`${activeAsset?.id ?? ''}-${actionType ?? ''}`} onSubmit={handleActionSubmit} className="space-y-4 pt-2">
            {actionType === 'UPDATE_PRICE' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-border/50 bg-muted/60 p-1">
                  <button
                    type="button"
                    onClick={() => setPriceMode('UNIT')}
                    className={cn(
                      "rounded-lg py-1.5 text-xs font-semibold transition",
                      priceMode === 'UNIT' ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    )}
                  >
                    ราคาต่อหน่วย
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceMode('TOTAL')}
                    className={cn(
                      "rounded-lg py-1.5 text-xs font-semibold transition",
                      priceMode === 'TOTAL' ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    )}
                  >
                    มูลค่ารวมปัจจุบัน
                  </button>
                </div>
                <div className="space-y-1.5">
                  <Label>
                    {priceMode === 'TOTAL' ? 'มูลค่ารวมปัจจุบันทั้งก้อน (฿)' : 'ราคาตลาดต่อหน่วย (฿)'}
                  </Label>
                  <Input
                    name="price"
                    type="number"
                    step="any"
                    required
                    defaultValue={
                      priceMode === 'TOTAL'
                        ? activeAsset
                          ? Math.round((activeAsset.currentPrice || (activeAsset.quantity > 0 ? activeAsset.costBasis / activeAsset.quantity : 0)) * activeAsset.quantity * 100) / 100
                          : ''
                        : activeAsset?.currentPrice || ''
                    }
                    min="0"
                  />
                  <p className="text-xs text-muted-foreground">
                    {priceMode === 'TOTAL'
                      ? 'เหมาะสำหรับ กบข. / PVD / กองทุนรวมที่รู้ยอดรวมปัจจุบัน ระบบจะไม่เปลี่ยนต้นทุนรวม'
                      : 'ระบบจะไม่อัปเดตต้นทุนรวม แต่จะเปลี่ยนแค่มูลค่าตลาดของพอร์ต'}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>จำนวนหน่วย</Label>
                    <Input name="quantity" type="number" step="any" required min="0.000001" max={actionType === 'SELL' ? activeAsset?.quantity : undefined} placeholder="0.00" />
                    {actionType === 'SELL' && <p className="text-xs text-rose-500">สูงสุด: {activeAsset?.quantity}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label>ราคาต่อหน่วย (฿)</Label>
                    <Input name="price" type="number" step="any" required min="0" placeholder="0.00" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>ค่าธรรมเนียม (฿)</Label>
                    <Input name="fee" type="number" step="any" min="0" defaultValue={0} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>วันที่</Label>
                    <Input name="date" type="date" required defaultValue={new Date().toISOString().split('T')[0]} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>หมายเหตุ (ไม่บังคับ)</Label>
                  <Input name="note" placeholder="ซื้อถัว, ล้างพอร์ต, ขายทำกำไร..." />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/50 bg-muted/40 p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={logTransaction}
                    onChange={(e) => setLogTransaction(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>
                    {actionType === 'BUY'
                      ? 'บันทึกลงรายการรายจ่ายเดือนนี้ให้อัตโนมัติด้วย'
                      : 'บันทึกลงรายการรายรับเดือนนี้ให้อัตโนมัติด้วย'}
                  </span>
                </label>
              </>
            )}

            <Button type="submit" disabled={formLoading} className={`w-full text-white h-11 rounded-xl shadow-md 
              ${actionType === 'BUY' ? 'bg-emerald-600 hover:bg-emerald-700' : 
                actionType === 'SELL' ? 'bg-rose-600 hover:bg-rose-700' : 
                'bg-blue-600 hover:bg-blue-700'}`}>
              {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {actionType === 'UPDATE_PRICE' ? 'บันทึกราคา' : actionType === 'BUY' ? 'ยืนยันการซื้อ' : 'ยืนยันการขาย'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Drill-down Asset Transactions */}
      <Dialog open={!!drillDownAsset} onOpenChange={(val) => !val && setDrillDownAsset(null)}>
        <DialogContent className="sm:max-w-[550px] glass-card">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              ประวัติการซื้อขาย: {drillDownAsset?.name} ({drillDownAsset?.ticker})
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto pr-2 space-y-3 mt-4">
            {!drillDownAsset?.transactions || drillDownAsset.transactions.length === 0 ? (
              <div className="text-center text-muted-foreground p-8 bg-secondary/20 rounded-xl">ยังไม่มีประวัติการเทรด</div>
            ) : (
              drillDownAsset.transactions.map(tx => (
                <div key={tx.id} className="flex justify-between items-center p-3 rounded-xl bg-background/50 border border-border/50 hover:bg-secondary/20 transition-colors group">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${tx.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'}`}>
                      {tx.type === 'BUY' ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <p className="font-bold">{tx.type === 'BUY' ? 'BUY' : 'SELL'}</p>
                        <p className="text-sm font-medium">{tx.quantity.toLocaleString(undefined, {maximumFractionDigits:4})} @ ฿{tx.price.toLocaleString()}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{new Date(tx.date).toLocaleDateString('th-TH')} {tx.fee > 0 && `· Fee: ฿${tx.fee}`} {tx.note && `· ${tx.note}`}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                       <p className="font-bold text-sm">฿{((tx.quantity * tx.price) + (tx.type === 'BUY' ? tx.fee : -tx.fee)).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                       <p className="text-xs text-muted-foreground">Total {tx.type === 'BUY' ? 'Paid' : 'Received'}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ml-2" onClick={() => handleDeleteTx(tx.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
