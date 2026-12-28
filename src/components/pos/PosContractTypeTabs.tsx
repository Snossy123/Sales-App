import { useState } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import type { ContractKind } from '../../lib/contractKinds'
import { Modal } from '../Modal'

const tabClass = (isActive: boolean) =>
  `inline-flex items-center justify-center rounded-lg px-md py-2 text-sm font-bold transition-colors ${
    isActive
      ? 'bg-primary text-on-primary shadow-sm'
      : 'border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
  }`

interface PosContractTypeTabsProps {
  onClear?: () => void
  activeContractKind?: ContractKind
  onContractKindSelect?: (kind: ContractKind) => void
}

const CONTRACT_KIND_TABS: { kind: ContractKind; label: string; to: string; dataTour: string }[] = [
  { kind: 'new_contract', label: 'تعاقد جديد', to: '/pos', dataTour: 'pos-tab-devices' },
  {
    kind: 'subscription_renewal',
    label: 'تجديد اشتراك',
    to: '/pos?contract_kind=subscription_renewal',
    dataTour: 'pos-kind-subscription_renewal',
  },
  {
    kind: 'ownership_transfer',
    label: 'نقل ملكية',
    to: '/pos?contract_kind=ownership_transfer',
    dataTour: 'pos-kind-ownership_transfer',
  },
]

export function PosContractTypeTabs({
  onClear,
  activeContractKind,
  onContractKindSelect,
}: PosContractTypeTabsProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const isOnPosDevices = location.pathname === '/pos'
  const urlKindRaw = searchParams.get('contract_kind')
  const urlKind: ContractKind =
    urlKindRaw === 'subscription_renewal' || urlKindRaw === 'ownership_transfer'
      ? urlKindRaw
      : 'new_contract'
  const currentKind = activeContractKind ?? urlKind

  return (
    <div
      data-tour="pos-contract-kind"
      className="mb-md flex flex-wrap items-center justify-between gap-sm"
    >
      <div className="flex flex-wrap gap-xs">
        {CONTRACT_KIND_TABS.map((tab) => {
          const isActive = isOnPosDevices && currentKind === tab.kind
          if (onContractKindSelect && isOnPosDevices) {
            return (
              <button
                key={tab.kind}
                type="button"
                data-tour={tab.dataTour}
                aria-pressed={isActive}
                onClick={() => onContractKindSelect(tab.kind)}
                className={tabClass(isActive)}
              >
                {tab.label}
              </button>
            )
          }
          return (
            <Link
              key={tab.kind}
              to={tab.to}
              data-tour={tab.dataTour}
              aria-current={isActive ? 'page' : undefined}
              className={tabClass(isActive)}
            >
              {tab.label}
            </Link>
          )
        })}
        <NavLink
          to="/pos/services"
          data-tour="pos-tab-services"
          className={({ isActive }) => tabClass(isActive)}
        >
          تعاقد خدمات
        </NavLink>
      </div>
      {onClear ? (
        <button
          type="button"
          data-tour="pos-clear"
          onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center rounded-lg border border-outline-variant px-md py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
        >
          مسح البيانات
        </button>
      ) : null}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="مسح البيانات"
        size="sm"
        footer={
          <div className="flex justify-end gap-sm">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-lg border border-outline-variant px-md py-2 text-sm font-bold text-on-surface-variant"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmOpen(false)
                onClear?.()
              }}
              className="rounded-lg bg-error px-md py-2 text-sm font-bold text-on-error"
            >
              مسح البيانات
            </button>
          </div>
        }
      >
        <p className="text-sm text-on-surface">هتمسح كل بيانات الفورم الحالي؟</p>
      </Modal>
    </div>
  )
}
