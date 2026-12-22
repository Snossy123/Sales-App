import { normalizeDigits } from '../lib/normalizeDigits'
import type { HelpArticle } from './types'

const COLLOQUIAL_FILLERS = new Set([
  'عايز',
  'عاوز',
  'عايزة',
  'محتاج',
  'ازاي',
  'إزاي',
  'فين',
  'اعمل',
  'اعمله',
  'ممكن',
  'اريد',
  'كيف',
  'how',
  'to',
  'the',
  'a',
  'in',
  'of',
  'for',
  'where',
  'can',
  'i',
  'do',
  'my',
  'is',
])

/**
 * Bidirectional Egyptian colloquial, Modern Standard Arabic, and English synonym groups.
 * Every term is stored in normalized form (no diacritics, unified alef/ya/taa-marbuta).
 */
const SYNONYM_GROUPS: string[][] = [
  ['تحصيل', 'احصل', 'حصل', 'collect', 'collection'],
  ['سداد', 'اسدد', 'دفع', 'ادفع', 'payment', 'pay'],
  ['قسط', 'اقساط', 'تقسيط', 'installment', 'installments', 'emi'],
  ['متاخر', 'متاخرات', 'تاخير', 'تأخر', 'مستحق', 'overdue', 'late', 'due'],
  ['غرامه', 'غرامة', 'فوايد', 'اعفاء', 'late fee', 'penalty', 'waive', 'waiver'],
  ['تصالح', 'تسويه', 'اتفاق', 'reconcile', 'reconciliation', 'settlement'],
  ['عكس', 'اعكس', 'استرداد', 'رد فلوس', 'ارجع فلوس', 'الغي دفعه', 'refund', 'reverse', 'reversal', 'void'],
  ['تعاقد', 'عقد', 'فاتوره', 'بيع', 'نقطه بيع', 'pos', 'contract', 'invoice', 'checkout', 'sale'],
  ['مراجعه', 'اعتماد', 'اعتمد', 'موافقه', 'رفض', 'ارفض', 'باسورد', 'كلمه سر', 'review', 'approve', 'approval', 'reject'],
  ['تركيب', 'ركب', 'فك', 'فني', 'دعم', 'مهمه', 'installation', 'install', 'uninstall', 'support', 'technician'],
  ['تجديد', 'جدد', 'اشتراك', 'باقه', 'renew', 'renewal', 'subscription'],
  ['استبدال', 'بدل', 'تبديل', 'غير جهاز', 'exchange', 'replace', 'swap'],
  ['استرجاع', 'مرتجع', 'رجع جهاز', 'ارجاع', 'return', 'returns'],
  ['الغاء', 'الغي', 'فسخ', 'cancel', 'cancellation'],
  ['نقل ملكيه', 'انقل ملكيه', 'تنازل', 'مالك جديد', 'transfer', 'ownership'],
  ['مخزون', 'مخزن', 'بضاعه', 'كميه', 'ستوك', 'inventory', 'stock', 'warehouse'],
  ['سيريال', 'مسلسل', 'ايمي', 'شريحه', 'برمجه', 'serial', 'imei', 'sim', 'programming'],
  ['عهده', 'صيانه', 'حركه', 'custody', 'maintenance', 'movement'],
  ['فرع', 'فروع', 'تبديل فرع', 'بدل فرع', 'اداره', 'مزامنه', 'اوفلاين', 'branch', 'switcher', 'offline', 'sync'],
  ['عميل', 'عملاء', 'زبون', 'مقنع', 'مخفي', 'خصوصيه', 'customer', 'client', 'masked', 'pii'],
  ['موزع', 'موزعين', 'تاجر', 'عموله', 'distributor', 'commission'],
  ['مستخدم', 'مستخدمين', 'يوزر', 'حساب', 'user', 'users', 'account'],
  ['دور', 'ادوار', 'رول', 'صلاحيه', 'صلاحيات', 'منع', 'role', 'roles', 'permission', 'permissions', 'rbac'],
  ['موظف', 'موظفين', 'موارد بشريه', 'hr', 'hrm', 'employee', 'employees'],
  ['حضور', 'انصراف', 'بصمه', 'ورديه', 'اجازه', 'attendance', 'zkteco', 'biometric', 'shift', 'leave'],
  ['راتب', 'رواتب', 'مرتب', 'مرتبات', 'سلفه', 'مسير', 'payroll', 'salary', 'advance', 'deduction'],
  ['طابعه', 'اطبع', 'طباعه', 'ايصال', 'ريسيت', 'ضمان', 'حراري', 'print', 'receipt', 'thermal', 'pos-80', 'warranty'],
  ['تقرير', 'تقارير', 'تصدير', 'اكسل', 'بيان', 'report', 'reports', 'csv', 'export'],
  ['تدقيق', 'لوج', 'سجل', 'audit', 'activity', 'log'],
  ['محذوف', 'سله', 'مهملات', 'استعاده', 'trash', 'restore', 'deleted'],
  ['اعدادات', 'ضبط', 'تهيئه', 'settings', 'config', 'configuration'],
  ['بحث', 'دور', 'ابحث', 'search', 'find'],
  ['ترشيح', 'ترشيحات', 'مكالمه', 'مهام', 'crm', 'referral', 'referrals', 'call', 'task', 'tasks', 'activity'],
  ['محاسبه', 'حسابات', 'قيد', 'قيود', 'ميزانيه', 'accounting', 'ledger', 'journal', 'budget'],
  ['توزيع', 'اسناد', 'محصل', 'assignment', 'assignments', 'assign', 'collector'],
  ['تحويل', 'محفظه', 'انستا', 'instapay', 'wallet', 'collection account'],
]

export function normalizeHelpSearchText(input: string): string {
  return normalizeDigits(input)
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

const NORMALIZED_GROUPS: string[][] = SYNONYM_GROUPS.map((group) =>
  group.map((term) => normalizeHelpSearchText(term)),
)

const SYNONYM_LOOKUP = new Map<string, Set<string>>()
for (const group of NORMALIZED_GROUPS) {
  for (const term of group) {
    const existing = SYNONYM_LOOKUP.get(term) ?? new Set<string>()
    for (const alias of group) existing.add(alias)
    SYNONYM_LOOKUP.set(term, existing)
  }
}

function expandTokenVariants(token: string): string[] {
  const variants = new Set<string>([token])
  // Strip common Arabic definite prefix "ال" for forgiving matching (e.g. "القسط" -> "قسط").
  const withoutAl = token.length > 3 && token.startsWith('ال') ? token.slice(2) : null
  if (withoutAl) variants.add(withoutAl)
  // Strip leading "و" conjunction when combined with a known word (e.g. "والغرامة").
  const withoutWa = token.length > 4 && token.startsWith('وال') ? token.slice(3) : null
  if (withoutWa) variants.add(withoutWa)

  for (const seed of Array.from(variants)) {
    const group = SYNONYM_LOOKUP.get(seed)
    if (group) {
      for (const alias of group) variants.add(alias)
    }
  }

  return Array.from(variants)
}

export function searchHelpArticles(
  allowedArticles: HelpArticle[],
  rawQuery: string,
): HelpArticle[] {
  const normalizedQuery = normalizeHelpSearchText(rawQuery)
  if (!normalizedQuery) return allowedArticles

  const rawTokens = normalizedQuery.split(' ').filter(Boolean)
  const contentTokens = rawTokens.filter((token) => !COLLOQUIAL_FILLERS.has(token))
  const effectiveTokens = contentTokens.length > 0 ? contentTokens : rawTokens

  const expandedPerToken = effectiveTokens.map(expandTokenVariants)
  const phraseSynonyms = SYNONYM_LOOKUP.get(normalizedQuery)
  const phraseVariants = phraseSynonyms ? Array.from(phraseSynonyms) : []

  const scored: Array<{ article: HelpArticle; score: number }> = []
  for (const article of allowedArticles) {
    const titleNorm = normalizeHelpSearchText(article.title)
    const summaryNorm = normalizeHelpSearchText(article.summary)
    const keywordsNorm = normalizeHelpSearchText(article.keywords.join(' '))
    const goalNorm = normalizeHelpSearchText(article.goal)
    const beforeNorm = normalizeHelpSearchText(article.beforeStart)
    const verifyNorm = normalizeHelpSearchText(article.verify)
    const impactNorm = normalizeHelpSearchText(article.impactWarning)
    const routesNorm = normalizeHelpSearchText(article.routes.join(' '))
    const stepsNorm = normalizeHelpSearchText(article.steps.join(' '))
    const errorsNorm = normalizeHelpSearchText(article.errors.join(' '))
    const fullNorm = `${titleNorm} ${keywordsNorm} ${summaryNorm} ${goalNorm} ${beforeNorm} ${verifyNorm} ${impactNorm} ${routesNorm} ${stepsNorm} ${errorsNorm}`

    const matchedAllTokens = expandedPerToken.every((variants) =>
      variants.some((variant) => fullNorm.includes(variant)),
    )
    const matchedPhrase =
      phraseVariants.length > 0 && phraseVariants.some((variant) => fullNorm.includes(variant))

    if (!matchedAllTokens && !matchedPhrase) continue

    let score = 0
    if (titleNorm.includes(normalizedQuery)) score += 120
    if (keywordsNorm.includes(normalizedQuery)) score += 100
    if (summaryNorm.includes(normalizedQuery)) score += 50
    if (routesNorm.includes(normalizedQuery)) score += 35

    for (const variants of expandedPerToken) {
      const exactToken = variants[0]
      if (titleNorm.includes(exactToken)) score += 30
      if (keywordsNorm.includes(exactToken)) score += 24
      if (summaryNorm.includes(exactToken)) score += 12
      if (variants.some((v) => titleNorm.includes(v))) score += 15
      if (variants.some((v) => keywordsNorm.includes(v))) score += 14
      if (variants.some((v) => errorsNorm.includes(v))) score += 8
      if (variants.some((v) => goalNorm.includes(v) || stepsNorm.includes(v))) score += 5
    }

    scored.push({ article, score })
  }

  return scored
    .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title))
    .map((entry) => entry.article)
}
