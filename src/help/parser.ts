import type { DemoRole } from '../api/types'
import type { OptionalModuleKey } from '../lib/moduleVisibility'
import type {
  HelpArticle,
  HelpArticleTroubleshootingItem,
  HelpFlagKey,
  HelpLocale,
  HelpSectionKey,
} from './types'

const VALID_LOCALES = new Set<HelpLocale>(['ar', 'en'])
const VALID_SECTIONS = new Set<HelpSectionKey>([
  'dashboard',
  'sales',
  'contracts',
  'installments',
  'review',
  'support',
  'customers',
  'inventory',
  'branches',
  'admin',
  'hrm',
  'accounting',
  'crm',
  'reports',
  'printing',
  'system',
])
const VALID_MODULES = new Set<OptionalModuleKey>(['crm', 'hrm', 'accounting'])
const VALID_FLAGS = new Set<HelpFlagKey>([
  'contextual_help_enabled',
  'crm_tasks_enabled',
  'crm_activities_enabled',
  'reconciliation_enabled',
  'require_invoice_review',
  'enable_installation_fee',
])

function stripQuotes(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'")
  }
  return trimmed
}

function parseInlineArray(raw: string): string[] {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) {
    return trimmed ? [stripQuotes(trimmed)] : []
  }
  const inner = trimmed.slice(1, -1).trim()
  if (!inner) return []
  return inner
    .split(',')
    .map((item) => stripQuotes(item))
    .filter(Boolean)
}

function parseFrontmatter(source: string): { meta: Record<string, string | string[]>; body: string } {
  const normalized = source.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    throw new Error('Help article is missing YAML frontmatter block')
  }
  const closingIndex = normalized.indexOf('\n---\n', 4)
  if (closingIndex === -1) {
    throw new Error('Help article frontmatter block is not closed')
  }

  const header = normalized.slice(4, closingIndex)
  const body = normalized.slice(closingIndex + 5).trim()
  const meta: Record<string, string | string[]> = {}
  let currentListKey: string | null = null

  for (const rawLine of header.split('\n')) {
    const line = rawLine.trimEnd()
    if (!line.trim() || line.trim().startsWith('#')) continue

    const listItemMatch = /^\s*-\s+(.+)$/.exec(line)
    if (listItemMatch && currentListKey) {
      const current = Array.isArray(meta[currentListKey]) ? (meta[currentListKey] as string[]) : []
      current.push(stripQuotes(listItemMatch[1]))
      meta[currentListKey] = current
      continue
    }

    const kvMatch = /^([a-zA-Z0-9_]+):\s*(.*)$/.exec(line)
    if (!kvMatch) continue

    const [, key, rawValue] = kvMatch
    if (rawValue === '') {
      meta[key] = []
      currentListKey = key
      continue
    }

    currentListKey = null
    if (rawValue.trim().startsWith('[')) {
      meta[key] = parseInlineArray(rawValue)
    } else {
      meta[key] = stripQuotes(rawValue)
    }
  }

  return { meta, body }
}

function asString(value: string | string[] | undefined, fallback = ''): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.join(' ').trim()
  return fallback
}

function asList(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.map((item) => item.trim()).filter(Boolean)
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function extractSections(body: string): {
  goal: string
  stepsMarkdown: string
  errorsMarkdown: string
  steps: string[]
  errors: string[]
  troubleshooting: HelpArticleTroubleshootingItem[]
} {
  const sections: Record<string, string[]> = {
    goal: [],
    steps: [],
    errors: [],
    other: [],
  }

  let bucket: keyof typeof sections = 'other'
  for (const line of body.split('\n')) {
    const headingMatch = /^##\s+(.+)$/.exec(line.trim())
    if (headingMatch) {
      const title = headingMatch[1].trim().toLowerCase()
      if (title.includes('الهدف') || title.includes('goal') || title.includes('purpose')) {
        bucket = 'goal'
      } else if (title.includes('الخطوات') || title.includes('steps') || title.includes('workflow')) {
        bucket = 'steps'
      } else if (
        title.includes('أخطاء') ||
        title.includes('الأخطاء') ||
        title.includes('common errors') ||
        title.includes('troubleshoot')
      ) {
        bucket = 'errors'
      } else {
        bucket = 'other'
      }
      continue
    }
    sections[bucket].push(line)
  }

  const goal = sections.goal.join('\n').trim()
  const stepsMarkdown = sections.steps.join('\n').trim()
  const errorsMarkdown = sections.errors.join('\n').trim()

  const steps = stepsMarkdown
    .split('\n')
    .map((line) => /^\s*\d+\.\s+(.+)$/.exec(line)?.[1]?.trim() ?? '')
    .filter(Boolean)

  const troubleshooting: HelpArticleTroubleshootingItem[] = []
  const errors: string[] = []
  for (const line of errorsMarkdown.split('\n')) {
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line)?.[1]?.trim()
    if (!bullet) continue
    errors.push(bullet)
    const boldSplit = /^\*\*(.+?)\*\*\s*[:—–-]\s*(.+)$/.exec(bullet)
    if (boldSplit) {
      troubleshooting.push({
        issue: boldSplit[1].trim(),
        solution: boldSplit[2].trim(),
      })
    } else {
      const colonIdx = bullet.indexOf(':')
      if (colonIdx > 0) {
        troubleshooting.push({
          issue: bullet.slice(0, colonIdx).replace(/\*\*/g, '').trim(),
          solution: bullet.slice(colonIdx + 1).trim(),
        })
      } else {
        troubleshooting.push({ issue: bullet, solution: '' })
      }
    }
  }

  return {
    goal,
    stepsMarkdown,
    errorsMarkdown,
    steps,
    errors,
    troubleshooting,
  }
}

export function parseHelpArticle(source: string, sourcePath = ''): HelpArticle {
  const { meta, body } = parseFrontmatter(source)
  const id = asString(meta.id)
  if (!id) throw new Error(`Help article ${sourcePath} is missing id`)

  const rawLocale = asString(meta.locale) as HelpLocale
  const locale: HelpLocale = VALID_LOCALES.has(rawLocale) ? rawLocale : 'ar'

  const rawSection = asString(meta.section) as HelpSectionKey
  if (!VALID_SECTIONS.has(rawSection)) {
    throw new Error(`Help article ${id} (${locale}) has invalid section "${rawSection}"`)
  }

  const title = asString(meta.title)
  if (!title) throw new Error(`Help article ${id} (${locale}) is missing title`)

  const summary = asString(meta.summary)
  const updatedAt = asString(meta.updatedAt || meta.updated_at)
  const routes = asList(meta.routes)
  const roles = asList(meta.roles) as DemoRole[]
  const permissions = asList(meta.permissions)
  const modules = asList(meta.modules).filter((m): m is OptionalModuleKey =>
    VALID_MODULES.has(m as OptionalModuleKey),
  )
  const flags = asList(meta.flags).filter((f): f is HelpFlagKey =>
    VALID_FLAGS.has(f as HelpFlagKey),
  )
  const related = asList(meta.related)
  const parsedSections = extractSections(body)
  const steps = parsedSections.steps.length > 0 ? parsedSections.steps : asList(meta.steps)
  const errors = parsedSections.errors.length > 0 ? parsedSections.errors : asList(meta.errors)

  return {
    id,
    locale,
    section: rawSection,
    routes,
    roles,
    permissions,
    modules,
    flags,
    title,
    summary,
    steps,
    errors,
    related,
    updatedAt,
    goal: parsedSections.goal || summary,
    bodyMarkdown: body,
    stepsMarkdown: parsedSections.stepsMarkdown,
    errorsMarkdown: parsedSections.errorsMarkdown,
    troubleshooting: parsedSections.troubleshooting,
    sourcePath,
  }
}
