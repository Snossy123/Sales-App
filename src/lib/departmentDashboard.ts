import type { Administration, Branch, Department, InventoryOverviewRow } from '../api/types'
import { formatNumber } from './format'

export interface DepartmentKpi {
  label: string
  value: string
  trendIcon: string
  trendText: string
  trendColor: string
}

export interface DepartmentHealthCard {
  label: string
  value: string
  subtitle?: string
  bg: string
  border: string
  labelColor: string
  valueColor: string
  icon: string
  iconColor: string
}

export interface DepartmentBranchRow {
  branchId: number
  code: string
  name: string
  address: string
  phone?: string | null
  isActive: boolean
}

export interface DepartmentDashboardData {
  kpis: DepartmentKpi[]
  healthCards: DepartmentHealthCard[]
  deviceRows: DepartmentBranchRow[]
  totalBranches: number
  distributedTotal: number
  totalDevices: number
}

function formatCount(value: number): string {
  return formatNumber(value)
}

function formatPct(part: number, total: number): string {
  if (total <= 0) return '0%'
  return `${formatNumber(Math.round((part / total) * 100))}%`
}

export function buildDepartmentDashboard(
  dept: Department | Administration,
  branches: Branch[],
  inventoryRows: InventoryOverviewRow[] = [],
): DepartmentDashboardData {
  const stock = dept.administration_stock
  const totalStock = stock?.quantity ?? 0
  const pending = stock?.pending ?? 0
  const distributed = stock?.distributed ?? 0
  const breakdown = stock?.breakdown

  let available = breakdown?.available ?? 0
  let soldTotal = breakdown?.sold ?? 0
  let reservedTotal = breakdown?.reserved ?? 0
  const inCustody = breakdown?.in_custody ?? 0
  const otherCount = breakdown?.other ?? 0

  if (!breakdown) {
    const branchInventory = inventoryRows.filter((row) => row.row_type === 'branch')
    soldTotal = branchInventory.reduce((sum, row) => sum + row.sold, 0)
    reservedTotal = branchInventory.reduce((sum, row) => sum + row.reserved, 0)
    available = branchInventory.reduce(
      (sum, row) => sum + Math.max(0, row.available ?? row.quantity - row.sold - row.reserved),
      0,
    )
  }

  const activeBranchCount = branches.filter((b) => b.is_active !== false).length
  const branchSummaryText =
    activeBranchCount === branches.length
      ? `${formatCount(branches.length)} فرع`
      : `${formatCount(activeBranchCount)} فرع نشط من ${formatCount(branches.length)}`

  const pendingRateText = formatPct(pending, totalStock)
  const distributionRateText = formatPct(distributed, totalStock)
  const sellThroughRateText = formatPct(soldTotal, distributed)

  const kpis: DepartmentKpi[] = [
    {
      label: 'إجمالي مخزون GPS',
      value: formatCount(totalStock),
      trendIcon: 'inventory',
      trendText: branchSummaryText,
      trendColor: 'text-primary',
    },
    {
      label: 'مخزون معلّق (مركزي)',
      value: formatCount(pending),
      trendIcon: 'pending_actions',
      trendText: pending > 0 ? `${pendingRateText} من الإجمالي · بانتظار التوزيع` : 'لا يوجد مخزون معلّق',
      trendColor: pending > 0 ? 'text-[#FF9800]' : 'text-on-surface-variant',
    },
    {
      label: 'موزّع على الفروع',
      value: formatCount(distributed),
      trendIcon: 'local_shipping',
      trendText: totalStock > 0 ? `${distributionRateText} من الإجمالي` : 'لا يوجد مخزون',
      trendColor: 'text-on-surface-variant',
    },
    {
      label: 'معدل البيع والربط',
      value: sellThroughRateText,
      trendIcon: soldTotal > 0 ? 'trending_up' : 'sell',
      trendText: distributed > 0 ? 'نسبة المباع من الموزّع' : 'لا توجد مبيعات بعد',
      trendColor: soldTotal > 0 ? 'text-[#34A853]' : 'text-on-surface-variant',
    },
  ]

  const healthCards: DepartmentHealthCard[] = [
    {
      label: 'متاح للبيع في الفروع',
      value: formatCount(available),
      subtitle: `${formatPct(available, distributed)} من الموزّع`,
      bg: 'bg-[#E3F2FD]',
      border: 'border-[#1976D220]',
      labelColor: 'text-[#1976D2]',
      valueColor: 'text-[#0D47A1]',
      icon: 'storefront',
      iconColor: 'text-[#1976D2]',
    },
    {
      label: 'تم البيع والربط',
      value: formatCount(soldTotal),
      subtitle: `${formatPct(soldTotal, distributed)} من الموزّع`,
      bg: 'bg-[#EAF6ED]',
      border: 'border-[#34A85320]',
      labelColor: 'text-[#34A853]',
      valueColor: 'text-[#155724]',
      icon: 'check_circle',
      iconColor: 'text-[#34A853]',
    },
    {
      label: 'في العهدة',
      value: formatCount(inCustody),
      subtitle: 'موظفين / عملاء / تشغيل',
      bg: 'bg-[#FFF4E5]',
      border: 'border-[#FF980020]',
      labelColor: 'text-[#FF9800]',
      valueColor: 'text-[#663C00]',
      icon: 'assignment_ind',
      iconColor: 'text-[#FF9800]',
    },
    {
      label: 'قيد النقل / الصيانة',
      value: formatCount(reservedTotal),
      subtitle: `${formatPct(reservedTotal, distributed)} من الموزّع`,
      bg: 'bg-[#FDECEA]',
      border: 'border-[#D32F2F20]',
      labelColor: 'text-[#D32F2F]',
      valueColor: 'text-[#5F1919]',
      icon: 'build',
      iconColor: 'text-[#D32F2F]',
    },
  ]

  if (otherCount > 0) {
    healthCards.push({
      label: 'حالات أخرى',
      value: formatCount(otherCount),
      subtitle: 'مرتجع / مستبدل / غيرها',
      bg: 'bg-surface-container',
      border: 'border-outline-variant',
      labelColor: 'text-on-surface-variant',
      valueColor: 'text-on-surface',
      icon: 'inventory_2',
      iconColor: 'text-on-surface-variant',
    })
  }

  const deviceRows: DepartmentBranchRow[] = branches.map((branch) => ({
    branchId: branch.id,
    code: branch.code,
    name: branch.name_ar || branch.name,
    address: branch.address || '—',
    phone: branch.phone ?? null,
    isActive: branch.is_active !== false,
  }))

  return {
    kpis,
    healthCards,
    deviceRows,
    totalBranches: branches.length,
    distributedTotal: distributed,
    totalDevices: totalStock,
  }
}
