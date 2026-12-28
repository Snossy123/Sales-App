import { create } from 'zustand'
import type { DeviceContractDraft } from './salesDraftStore'

export const SUSPENDED_POS_STORAGE_KEY = 'pos-suspended-contracts-v1'
const LEGACY_DRAFT_LOCAL_KEYS = ['procedure-drafts']
const LEGACY_DRAFT_SESSION_KEYS = ['sales-form-drafts']

export interface SuspendedPosContract {
  id: string
  userId: number
  updatedAt: number
  payload: DeviceContractDraft
}

interface StoredState {
  contracts: SuspendedPosContract[]
}

interface DraftStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem?: (key: string) => void
}

interface SuspendedPosState extends StoredState {
  park: (userId: number, id: string, payload: DeviceContractDraft) => void
  remove: (userId: number, id: string) => void
  listForUser: (userId: number | null) => SuspendedPosContract[]
}

export function purgeLegacyDraftStorage() {
  try {
    if (typeof localStorage !== 'undefined') {
      for (const key of LEGACY_DRAFT_LOCAL_KEYS) localStorage.removeItem(key)
    }
  } catch {
    /* ignore storage cleanup errors */
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      for (const key of LEGACY_DRAFT_SESSION_KEYS) sessionStorage.removeItem(key)
    }
  } catch {
    /* ignore storage cleanup errors */
  }
}

const empty = (): StoredState => ({ contracts: [] })

export function createSuspendedPosStore(storage: DraftStorage, options?: { purgeLegacy?: boolean }) {
  if (options?.purgeLegacy) purgeLegacyDraftStorage()

  let initial = empty()
  let shouldStripLegacySession = false
  try {
    const raw = storage.getItem(SUSPENDED_POS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { contracts?: SuspendedPosContract[]; sessions?: unknown }
      if (Array.isArray(parsed.contracts)) {
        initial = { contracts: parsed.contracts }
        // Drop legacy auto-restore `sessions` / `activeId` so opening POS always starts clean.
        if (parsed.sessions !== undefined) shouldStripLegacySession = true
      }
    }
  } catch {
    /* An unavailable store is reported on the first attempted explicit suspend. */
  }

  if (shouldStripLegacySession) {
    try {
      storage.setItem(SUSPENDED_POS_STORAGE_KEY, JSON.stringify(initial))
    } catch {
      /* ignore migration write errors */
    }
  }

  return create<SuspendedPosState>()((set, get) => {
    const commit = (next: StoredState) => {
      // Persist before publishing the transition: quota errors must leave the form intact.
      const serialized = JSON.stringify(next)
      storage.setItem(SUSPENDED_POS_STORAGE_KEY, serialized)
      set(JSON.parse(serialized) as StoredState)
    }
    const upsert = (contracts: SuspendedPosContract[], contract: SuspendedPosContract) => [
      ...contracts.filter((entry) => entry.userId !== contract.userId || entry.id !== contract.id),
      contract,
    ]

    return {
      ...initial,
      park: (userId, id, payload) => {
        const state = get()
        commit({
          contracts: upsert(state.contracts, { id, userId, payload, updatedAt: Date.now() }),
        })
      },
      remove: (userId, id) => {
        const state = get()
        commit({
          contracts: state.contracts.filter((entry) => entry.userId !== userId || entry.id !== id),
        })
      },
      listForUser: (userId) => {
        if (userId == null) return []
        return get()
          .contracts.filter((entry) => entry.userId === userId)
          .sort((a, b) => b.updatedAt - a.updatedAt)
      },
    }
  })
}

const browserStorage: DraftStorage = {
  getItem: (key) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
}

export const useSuspendedPosStore = createSuspendedPosStore(browserStorage, { purgeLegacy: true })
