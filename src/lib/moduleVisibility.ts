export type OptionalModuleKey = 'crm' | 'hrm' | 'accounting'

const MODULE_PATH_PREFIXES: { key: OptionalModuleKey; prefix: string }[] = [
  { key: 'accounting', prefix: '/accounting' },
  { key: 'hrm', prefix: '/hrm' },
  { key: 'crm', prefix: '/crm' },
]

export function moduleForPath(path: string): OptionalModuleKey | null {
  const normalized = path.replace(/\/$/, '') || '/'
  for (const entry of MODULE_PATH_PREFIXES) {
    if (normalized === entry.prefix || normalized.startsWith(`${entry.prefix}/`)) {
      return entry.key
    }
  }
  return null
}

/** Missing or null enabled_modules preserves default-enabled behavior. */
export function isModuleEnabled(
  module: OptionalModuleKey,
  enabledModules?: string[] | null,
): boolean {
  if (enabledModules == null) return true
  return enabledModules.includes(module)
}

export function isPathModuleEnabled(
  path: string,
  enabledModules?: string[] | null,
): boolean {
  const mod = moduleForPath(path)
  if (!mod) return true
  return isModuleEnabled(mod, enabledModules)
}
