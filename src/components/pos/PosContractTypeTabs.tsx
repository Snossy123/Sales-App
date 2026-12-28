import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Modal } from '../Modal'

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center justify-center rounded-lg px-md py-2 text-sm font-bold transition-colors ${
    isActive
      ? 'bg-primary text-on-primary shadow-sm'
      : 'border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
  }`

interface PosContractTypeTabsProps {
  onClear?: () => void
}

export function PosContractTypeTabs({ onClear }: PosContractTypeTabsProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <div className="mb-md flex flex-wrap items-center justify-between gap-sm">
      <div className="flex flex-wrap gap-xs">
        <NavLink to="/pos" end data-tour="pos-tab-devices" className={tabClass}>
          تعاقد جديد (أجهزة)
        </NavLink>
        <NavLink to="/pos/services" data-tour="pos-tab-services" className={tabClass}>
          تعاقد خدمات
        </NavLink>
        <NavLink to="/sales/accessories" data-tour="pos-tab-accessories" className={tabClass}>
          بيع إكسسوار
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
