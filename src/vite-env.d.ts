/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  readonly VITE_APP_VERSION?: string
  readonly VITE_BUILD_SHA?: string
  readonly VITE_BUILD_TIME?: string
  readonly VITE_TOUR_PREFERENCES_URL?: string
  readonly VITE_TOUR_SYNC_API?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __APP_VERSION__: string
declare const __BUILD_SHA__: string
declare const __BUILD_TIME__: string
