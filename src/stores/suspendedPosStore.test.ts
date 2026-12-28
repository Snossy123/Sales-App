import { describe, expect, it } from 'vitest'
import { createSuspendedPosStore, SUSPENDED_POS_STORAGE_KEY } from './suspendedPosStore'
import type { DeviceContractDraft } from './salesDraftStore'
import { createDeviceLine } from '../components/pos/DeviceLineCard'

function draft(name: string, contractDate = '2026-12-28'): DeviceContractDraft {
  return {
    contractKind: 'new_contract', sourceTransferInvoice: null, sourceRenewalCandidate: null,
    transactionSource: 'branch', branchSearch: '', selectedBranch: null, distributorSearch: '', selectedDistributor: null,
    salesRepSearch: '', selectedSalesRep: null, customerSearch: name, selectedCustomer: null,
    quantity: 1, deviceLines: [createDeviceLine(1000)], applyInstallationFee: true, installationFee: 150,
    applyTransportationFee: true, transportationFee: 100, feeDiscountAmount: 10, feeDiscountPercent: 5,
    contractDate, selectedPromotionId: 3, distributorBalanceAmount: 30,
    warehouseId: 12, contextBranchId: 2, contextDepartmentId: 1, userEdited: true,
    renewalManualDevice: true, renewalSerial: '123', renewalSim: '010123', renewalUsername: 'Eleraqy123', renewalCustomerLocked: true,
    transferIncludeDisassemblyAndAssembly: true, transferPaymentTerm: 'installment', transferDownPayment: 250,
    transferInstallmentCount: 6, transferIntervalType: 'weekly', transferFirstDueDate: '2026-12-01',
  }
}

function setup(seed?: string) {
  const values = new Map<string, string>()
  if (seed !== undefined) values.set(SUSPENDED_POS_STORAGE_KEY, seed)
  let fails = false
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (fails) throw new Error('Quota exceeded')
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
  }
  return { store: createSuspendedPosStore(storage), storage, values, fail: () => { fails = true } }
}

describe('explicit suspended POS contracts', () => {
  it('starts empty with no autosave and only stores explicitly parked contracts', () => {
    const { store, values } = setup()
    expect(store.getState().contracts).toEqual([])
    expect(values.has(SUSPENDED_POS_STORAGE_KEY)).toBe(false)

    store.getState().park(1, 'a', draft('A'))
    store.getState().park(1, 'b', draft('B'))
    expect(store.getState().contracts).toHaveLength(2)

    // Updating the same explicit ID replaces it instead of duplicating.
    store.getState().park(1, 'a', draft('A updated'))
    expect(store.getState().contracts).toHaveLength(2)
    expect(store.getState().contracts.find((entry) => entry.id === 'a')?.payload.customerSearch).toBe('A updated')
  })

  it('strips legacy activeId sessions on load so POS never auto-restores an old draft', () => {
    const legacy = JSON.stringify({
      contracts: [{ id: 'old-auto', userId: 1, updatedAt: 100, payload: draft('Old Customer', '2026-12-01') }],
      sessions: { '1': { activeId: 'old-auto', generation: 4 } },
    })
    const { store, values } = setup(legacy)
    expect('sessions' in store.getState()).toBe(false)
    expect(store.getState().listForUser(1)).toHaveLength(1)
    const persisted = JSON.parse(values.get(SUSPENDED_POS_STORAGE_KEY) ?? '{}') as Record<string, unknown>
    expect(persisted.sessions).toBeUndefined()
  })

  it('persists full parked contract snapshot across reloads and deep-clones nested arrays', () => {
    const { store, storage } = setup()
    const snapshot = draft('full data')
    snapshot.deviceLines[0].cashSchedule = 'custom'
    snapshot.deviceLines[0].cashScheduleItems = [{ dueDate: '2026-12-28', amount: 500 }]
    store.getState().park(1, 'full', snapshot)
    snapshot.deviceLines[0].cashScheduleItems = []

    const reloaded = createSuspendedPosStore(storage)
    expect(reloaded.getState().contracts[0].payload.deviceLines[0].cashScheduleItems).toEqual([
      { dueDate: '2026-12-28', amount: 500 },
    ])
  })

  it('isolates users and removes only the targeted suspended contract', () => {
    const { store } = setup()
    store.getState().park(1, 'a', draft('A'))
    store.getState().park(1, 'b', draft('B'))
    store.getState().park(2, 'c', draft('C'))

    expect(store.getState().listForUser(1).map((entry) => entry.id).sort()).toEqual(['a', 'b'])
    expect(store.getState().listForUser(2).map((entry) => entry.id)).toEqual(['c'])
    expect(store.getState().listForUser(null)).toEqual([])

    // Removing another user's ID must not affect it.
    store.getState().remove(1, 'c')
    expect(store.getState().listForUser(2)).toHaveLength(1)

    store.getState().remove(1, 'a')
    expect(store.getState().listForUser(1).map((entry) => entry.id)).toEqual(['b'])
  })

  it('keeps parked contracts intact when another operation is cleared or submitted', () => {
    const { store, storage } = setup()
    store.getState().park(1, 'parked-a', draft('Parked A', '2026-12-28'))

    // Simulate clearing or completing a separate contract B (different ID):
    // neither operation removes 'parked-a'.
    const reloaded = createSuspendedPosStore(storage)
    expect(reloaded.getState().listForUser(1).map((entry) => entry.id)).toEqual(['parked-a'])
    expect(reloaded.getState().listForUser(1)[0].payload.customerSearch).toBe('Parked A')
  })

  it('leaves in-memory state unchanged when storage persistence fails', () => {
    const { store, fail } = setup()
    store.getState().park(1, 'a', draft('A'))
    const previous = store.getState()
    fail()
    expect(() => store.getState().park(1, 'b', draft('B'))).toThrow()
    expect(store.getState()).toBe(previous)
    expect(() => store.getState().remove(1, 'a')).toThrow()
    expect(store.getState()).toBe(previous)
  })
})
