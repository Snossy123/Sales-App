import type { DemoRole } from '../api/types'

export type TourId =
  | 'dashboard'
  | 'pos'
  | 'invoices'
  | 'accounting'
  | 'hrm'
  | 'crm'
  | 'reports'
  // 10 priority task-guided tours linked from HELP_INTENT_REGISTRY
  | 'contract-create'
  | 'subscription-renew'
  | 'ownership-transfer'
  | 'installment-collect'
  | 'customer-create'
  | 'device-exchange-return'
  | 'problem-maintenance'
  | 'inventory-add'
  | 'leave-request'
  | 'payroll-monthly'

export type TourLocale = 'ar' | 'en'

export interface LocalizedText {
  ar: string
  en: string
}

export interface TourStepWaitForAction {
  event: 'click' | 'input' | 'change' | 'focus'
  selector?: string
}

export interface TourStepValidation {
  selector: string
  rule: 'exists' | 'nonEmpty' | 'checked' | 'selectedValue'
}

export interface TourStepConfig {
  id: string
  target: string
  title: LocalizedText
  content: LocalizedText
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'auto'
  permissions?: string[]
  roles?: DemoRole[]
  requiresRoute?: string
  /** Optional wait for user interaction on the highlighted element (never auto-executes). */
  waitForAction?: TourStepWaitForAction
  /** Deterministic DOM validation checked before advancing to the next step. */
  validate?: TourStepValidation
  validationMessage?: LocalizedText
  /** Marks payment / approval / delete / save steps so user always confirms manually. */
  sensitive?: boolean
  /** When true, skip step gracefully if target element is absent or hidden. */
  optional?: boolean
  /** Allow skipping this step even when validation is present (default: true). */
  allowSkip?: boolean
  /** Override max wait time for delayed / modal-rendered targets. */
  waitTimeoutMs?: number
  /** Optional Help Guide article id for cross-reference. */
  guideArticleId?: string
}

export interface TourConfig {
  id: TourId
  route: string
  /** Optional guide article linked to this tour (mirrors Intent Registry). */
  guideArticleId?: string
  steps: TourStepConfig[]
}

export interface UserTourPreferences {
  tours?: Partial<Record<TourId, boolean>>
}
