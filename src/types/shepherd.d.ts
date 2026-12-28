declare module 'shepherd.js' {
  export interface Step {
    id?: string
    getElement(): HTMLElement | null | undefined
  }

  export interface StepButton {
    text?: string
    classes?: string
    action?: () => void
  }

  export interface StepOptions {
    id?: string
    title?: string
    text?: string
    attachTo?: { element?: string; on?: string }
    buttons?: StepButton[]
    beforeShowPromise?: () => Promise<void>
    classes?: string
    cancelIcon?: { enabled?: boolean; label?: string }
    when?: Record<string, () => void>
  }

  export interface TourOptions {
    useModalOverlay?: boolean
    exitOnEsc?: boolean
    keyboardNavigation?: boolean
    defaultStepOptions?: Record<string, unknown>
  }

  export class Tour {
    constructor(options?: TourOptions)
    addStep(options: StepOptions): void
    getCurrentStep(): Step | null | undefined
    start(): void
    show(key?: string | number, forward?: boolean): void
    next(): void
    back(): void
    complete(): void
    cancel(): void
    isActive(): boolean
    on(event: string, handler: () => void): void
  }

  const Shepherd: {
    Tour: typeof Tour
  }

  export default Shepherd
}
