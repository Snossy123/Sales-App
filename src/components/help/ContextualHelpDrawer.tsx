import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { buildHelpCoverageReport } from '../../help/coverage'
import { buildIntentDeepLink, canAccessIntent, getIntentsByGuideArticleId } from '../../help/intentRegistry'
import { getAllHelpArticles } from '../../help/registry'
import type { HelpArticle, HelpLocale, HelpSectionKey } from '../../help/types'
import { useTourRunner } from '../../hooks/usePageTour'
import { useAuthStore } from '../../stores/authStore'
import { useContextStore } from '../../stores/contextStore'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { Icon } from '../Icon'

const SECTION_LABELS: Record<HelpSectionKey, { ar: string; en: string }> = {
  dashboard: { ar: 'لوحة التحكم', en: 'Dashboard' },
  sales: { ar: 'المبيعات ونقطة البيع', en: 'Sales & POS' },
  contracts: { ar: 'العقود والمشاكل', en: 'Contracts & Cases' },
  installments: { ar: 'الأقساط والتحصيل', en: 'Installments & Collection' },
  review: { ar: 'المراجعة والمصروفات', en: 'Review & Expenses' },
  support: { ar: 'التركيب والدعم', en: 'Installation & Support' },
  customers: { ar: 'العملاء والموزعون', en: 'Customers & Distributors' },
  inventory: { ar: 'المخزون والسيريال', en: 'Inventory & Serials' },
  branches: { ar: 'الفروع والمزامنة', en: 'Branches & Sync' },
  admin: { ar: 'الإدارة والإعدادات', en: 'Admin & Settings' },
  hrm: { ar: 'الموارد البشرية', en: 'HRM' },
  accounting: { ar: 'المحاسبة', en: 'Accounting' },
  crm: { ar: 'المبيعات والترشيحات', en: 'CRM & Referrals' },
  reports: { ar: 'التقارير وCSV', en: 'Reports & CSV' },
  printing: { ar: 'الطباعة والنماذج', en: 'Printing & Templates' },
  system: { ar: 'النظام والحساب', en: 'System & Account' },
}

const COPY = {
  ar: {
    drawerTitle: 'مساعدة الصفحة',
    close: 'إغلاق المساعدة',
    searchPlaceholder: 'اكتب سؤالك بالعامية أو بالعربي/الإنجليزي...',
    clearSearch: 'مسح البحث',
    currentPage: 'هذه الصفحة',
    backToPageArticle: 'العودة إلى شرح الصفحة الحالية',
    goal: 'الهدف',
    beforeStart: 'قبل ما تبدأ',
    steps: 'الخطوات',
    verify: 'النتيجة وكيف تتحقق',
    impactWarning: 'تنبيه الأثر المالي/المخزني والتراجع',
    errors: 'الأخطاء الشائعة وحلولها',
    related: 'روابط سير العمل المرتبطة',
    updatedAt: 'آخر تحديث',
    noArticleTitle: 'لا يوجد مقال مخصص لهذه الصفحة بعد',
    noArticleHint: 'استخدم البحث أعلاه أو اختر أقرب مقال من قسمك المسموح به أدناه.',
    closestArticles: 'مقالات القسم الأقرب',
    noSearchResults: 'لا توجد نتائج مطابقة ضمن المقالات المسموحة لك.',
    searchResults: 'نتائج البحث',
    openManual: 'فتح الدليل الشامل',
    coverageToggle: 'تقرير التغطية',
    coverageTitle: 'تغطية المسارات والتبويبات (دون بيانات حساسة)',
    coverageSummary: (covered: number, total: number) => `${covered} من ${total} مسارًا نشطًا مغطى بالعربية والإنجليزية`,
    coverageMissing: 'مسارات بلا مقال',
    coverageMissingTabs: 'تبويبات غير موثقة',
    coverageNoneMissing: 'جميع المسارات والتبويبات النشطة مغطاة حاليًا.',
    coverageExcluded: 'مسارات مستثناة من نطاق زر ؟',
    allAllowedHint: 'النتائج والأقسام تقتصر على صلاحياتك والوحدات المفعلة فقط.',
  },
  en: {
    drawerTitle: 'Page Help',
    close: 'Close help',
    searchPlaceholder: 'Search in Arabic, colloquial phrases, or English...',
    clearSearch: 'Clear search',
    currentPage: 'This page',
    backToPageArticle: 'Back to current page guide',
    goal: 'Goal',
    beforeStart: 'Before You Start',
    steps: 'Steps',
    verify: 'Result & How to Verify',
    impactWarning: 'Financial / Stock Impact & Rollback',
    errors: 'Common Errors & Solutions',
    related: 'Related Workflow Guides',
    updatedAt: 'Last updated',
    noArticleTitle: 'No dedicated guide for this page yet',
    noArticleHint: 'Use search above or pick the closest permitted article below.',
    closestArticles: 'Closest Section Articles',
    noSearchResults: 'No matching articles inside your permitted help scope.',
    searchResults: 'Search Results',
    openManual: 'Open Full User Manual',
    coverageToggle: 'Coverage',
    coverageTitle: 'Route & Tab Coverage (No Sensitive Data)',
    coverageSummary: (covered: number, total: number) => `${covered} of ${total} active routes covered in AR & EN`,
    coverageMissing: 'Routes without an article',
    coverageMissingTabs: 'Undocumented tabs',
    coverageNoneMissing: 'All active staff routes and tabs are covered.',
    coverageExcluded: 'Routes excluded from ? scope',
    allAllowedHint: 'Results and sections are strictly filtered by your permissions and enabled modules.',
  },
} as const

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',')

  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true',
  )
}

export interface ContextualHelpDrawerProps {
  open: boolean
  locale: HelpLocale
  pathname: string
  matchedArticle: HelpArticle | null
  activeArticle: HelpArticle | null
  relatedArticles: HelpArticle[]
  closestArticles: HelpArticle[]
  searchQuery: string
  searchResults: HelpArticle[]
  canOpenFullManual: boolean
  canViewCoverage: boolean
  onLocaleChange: (locale: HelpLocale) => void
  onSearchChange: (value: string) => void
  onSelectArticle: (article: HelpArticle, source: 'search' | 'related' | 'fallback') => void
  onBackToCurrentPage: () => void
  onClose: () => void
}

export function ContextualHelpDrawer({
  open,
  locale,
  pathname,
  matchedArticle,
  activeArticle,
  relatedArticles,
  closestArticles,
  searchQuery,
  searchResults,
  canOpenFullManual,
  canViewCoverage,
  onLocaleChange,
  onSearchChange,
  onSelectArticle,
  onBackToCurrentPage,
  onClose,
}: ContextualHelpDrawerProps) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const branchId = useAuthStore((s) => s.branchId)
  const departmentId = useAuthStore((s) => s.departmentId)
  const departments = useContextStore((s) => s.departments)
  const organization = useOrgSettingsStore((s) => s.organization)
  const general = useOrgSettingsStore((s) => s.general)
  const { startTour } = useTourRunner()
  const copy = COPY[locale]
  const dir = locale === 'ar' ? 'rtl' : 'ltr'
  const drawerRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [showCoverage, setShowCoverage] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)

  const linkedIntents = useMemo(() => {
    if (!activeArticle || !user) return []
    const enabledModules = organization?.enabled_modules ?? user.organization?.enabled_modules
    return getIntentsByGuideArticleId(activeArticle.id).filter((intent) =>
      canAccessIntent(intent, {
        user,
        departmentId,
        departments,
        enabledModules,
        general,
      }),
    )
  }, [activeArticle, departmentId, departments, general, organization, user])

  if (prevOpen !== open) {
    setPrevOpen(open)
    if (!open) {
      setShowCoverage(false)
    }
  }

  const coverage = useMemo(() => {
    if (!open || !canViewCoverage || !showCoverage) return null
    return buildHelpCoverageReport(getAllHelpArticles('ar'), getAllHelpArticles('en'))
  }, [open, canViewCoverage, showCoverage])

  useEffect(() => {
    if (!open) return
    closeButtonRef.current?.focus({ preventScroll: true })
  }, [open])

  // Lock background page scroll while drawer is open and trap Tab/Shift+Tab inside the drawer.
  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleTrapKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const drawerEl = drawerRef.current
      if (!drawerEl) return
      const focusables = getFocusableElements(drawerEl)
      if (focusables.length === 0) {
        event.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null

      if (event.shiftKey) {
        if (!active || active === first || !drawerEl.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (!active || active === last || !drawerEl.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleTrapKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleTrapKeyDown)
    }
  }, [open])

  if (!open) return null

  const trimmedQuery = searchQuery.trim()
  const isViewingAlternate =
    Boolean(activeArticle) && Boolean(matchedArticle) && activeArticle?.id !== matchedArticle?.id
  const displayRouteBadge = pathname.split('?')[0] || '/'

  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end print:hidden"
      dir={dir}
      data-testid="contextual-help-overlay"
    >
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-black/30 backdrop-blur-[1px] transition-opacity motion-reduce:transition-none"
      />

      <aside
        ref={drawerRef}
        id="contextual-help-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={copy.drawerTitle}
        data-testid="contextual-help-drawer"
        dir={dir}
        className="relative flex h-full w-full max-w-[min(100vw,30rem)] flex-col border-s border-outline-variant bg-surface-container-lowest text-on-surface shadow-2xl"
      >
        <header
          className="flex items-center justify-between gap-sm border-b border-outline-variant bg-surface px-md py-3"
          style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex min-w-0 items-center gap-sm">
            <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-base font-black text-primary sm:flex">
              {locale === 'ar' ? '؟' : '?'}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-on-surface">{copy.drawerTitle}</h2>
              <p className="truncate text-[11px] text-on-surface-variant" dir="ltr">
                {displayRouteBadge}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-xs">
            <div
              role="group"
              aria-label={locale === 'ar' ? 'لغة المساعدة' : 'Help language'}
              className="flex overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low text-xs font-bold"
            >
              <button
                type="button"
                data-testid="help-locale-ar"
                onClick={() => onLocaleChange('ar')}
                aria-pressed={locale === 'ar'}
                className={`min-h-[44px] min-w-[44px] px-2.5 transition-colors motion-reduce:transition-none ${
                  locale === 'ar'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                عربي
              </button>
              <button
                type="button"
                data-testid="help-locale-en"
                onClick={() => onLocaleChange('en')}
                aria-pressed={locale === 'en'}
                className={`min-h-[44px] min-w-[44px] px-2.5 transition-colors motion-reduce:transition-none ${
                  locale === 'en'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                EN
              </button>
            </div>

            {canViewCoverage && (
              <button
                type="button"
                data-testid="help-coverage-toggle"
                onClick={() => setShowCoverage((prev) => !prev)}
                aria-pressed={showCoverage}
                aria-label={copy.coverageToggle}
                title={copy.coverageToggle}
                className={`flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-colors hover:bg-surface-container motion-reduce:transition-none ${
                  showCoverage ? 'bg-primary/15 text-primary' : 'text-on-surface-variant'
                }`}
              >
                <Icon name="fact_check" size={20} className="no-flip" />
              </button>
            )}

            <button
              ref={closeButtonRef}
              type="button"
              data-testid="contextual-help-close"
              onClick={onClose}
              aria-label={copy.close}
              className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface motion-reduce:transition-none"
            >
              <Icon name="close" size={22} className="no-flip" />
            </button>
          </div>
        </header>

        <div className="border-b border-outline-variant/80 bg-surface-container-low/50 px-md py-2.5">
          <div className="flex min-h-[44px] items-center gap-xs rounded-xl border border-outline-variant bg-surface-container-lowest px-sm py-1 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <Icon name="search" size={18} className="shrink-0 text-on-surface-variant no-flip" />
            <input
              ref={searchInputRef}
              type="search"
              data-testid="contextual-help-search"
              value={searchQuery}
              onChange={(e) => {
                setShowCoverage(false)
                onSearchChange(e.target.value)
              }}
              placeholder={copy.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-on-surface outline-none placeholder:text-on-surface-variant/80"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={copy.clearSearch}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
              >
                <Icon name="close" size={16} className="no-flip" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-md py-md">
          {showCoverage && coverage ? (
            <section className="space-y-md" data-testid="contextual-help-coverage">
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-sm">
                <h3 className="text-sm font-bold text-primary">{copy.coverageTitle}</h3>
                <p className="mt-xs text-xs text-on-surface">
                  {copy.coverageSummary(coverage.coveredBothCount, coverage.totalRoutes)}
                </p>
              </div>

              <div>
                <h4 className="mb-xs text-xs font-bold text-on-surface">{copy.coverageMissing}</h4>
                {coverage.missingAr.length === 0 && coverage.missingEn.length === 0 && coverage.missingTabs.length === 0 ? (
                  <p className="rounded-lg border border-outline-variant/60 bg-surface-container-low p-sm text-xs text-on-surface">
                    {copy.coverageNoneMissing}
                  </p>
                ) : (
                  <div className="space-y-sm text-xs">
                    {[...new Set([...coverage.missingAr, ...coverage.missingEn].map((e) => e.pattern))].length > 0 && (
                      <ul className="space-y-xs">
                        {[...new Set([...coverage.missingAr, ...coverage.missingEn].map((e) => e.pattern))].map(
                          (pattern) => (
                            <li
                              key={pattern}
                              dir="ltr"
                              className="rounded-lg border border-error/25 bg-error-container/30 px-sm py-1.5 font-mono text-on-surface"
                            >
                              {pattern}
                            </li>
                          ),
                        )}
                      </ul>
                    )}
                    {coverage.missingTabs.length > 0 && (
                      <div>
                        <p className="mb-xs font-bold text-on-surface">{copy.coverageMissingTabs}</p>
                        <ul className="space-y-xs">
                          {coverage.missingTabs.map((entry) => (
                            <li
                              key={entry.pattern}
                              className="rounded-lg border border-tertiary/30 bg-tertiary/5 px-sm py-1.5"
                            >
                              <span className="font-mono font-semibold text-on-surface" dir="ltr">
                                {entry.pattern}
                              </span>
                              <span className="block text-[11px] text-on-surface-variant">
                                {[...entry.missingTabsAr, ...entry.missingTabsEn].join(' · ')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-xs text-xs font-bold text-on-surface">{copy.coverageExcluded}</h4>
                <ul className="space-y-xs text-xs">
                  {coverage.excludedRoutes.map((item) => (
                    <li
                      key={item.pattern}
                      className="rounded-lg border border-outline-variant/60 bg-surface-container-low px-sm py-1.5"
                    >
                      <span className="font-mono font-semibold text-on-surface" dir="ltr">
                        {item.pattern}
                      </span>
                      <span className="block text-[11px] text-on-surface-variant">{item.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : trimmedQuery ? (
            <section className="space-y-sm" data-testid="contextual-help-search-results">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-on-surface-variant">
                  {copy.searchResults} ({searchResults.length})
                </h3>
              </div>
              {searchResults.length === 0 ? (
                <p className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-md text-center text-sm text-on-surface-variant">
                  {copy.noSearchResults}
                </p>
              ) : (
                <ul className="space-y-xs">
                  {searchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelectArticle(item, 'search')}
                        className="min-h-[44px] w-full rounded-xl border border-outline-variant/80 bg-surface p-sm text-start transition hover:border-primary/40 hover:bg-primary/5 motion-reduce:transition-none"
                      >
                        <div className="flex items-center justify-between gap-xs">
                          <span className="text-sm font-bold text-on-surface">{item.title}</span>
                          <span className="shrink-0 rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                            {SECTION_LABELS[item.section][locale]}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-on-surface-variant">{item.summary}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : activeArticle ? (
            <article className="space-y-md" data-testid="contextual-help-article">
              {isViewingAlternate && (
                <button
                  type="button"
                  onClick={onBackToCurrentPage}
                  className="inline-flex min-h-[44px] items-center gap-xs rounded-lg border border-outline-variant bg-surface-container-low px-sm py-1.5 text-xs font-bold text-primary hover:bg-surface-container"
                >
                  <Icon
                    name={locale === 'ar' ? 'arrow_forward' : 'arrow_back'}
                    size={16}
                    className="no-flip"
                  />
                  <span>{copy.backToPageArticle}</span>
                </button>
              )}

              <div className="space-y-xs border-b border-outline-variant/70 pb-sm">
                <div className="flex flex-wrap items-center gap-xs">
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                    {SECTION_LABELS[activeArticle.section][locale]}
                  </span>
                  {activeArticle.id === matchedArticle?.id && (
                    <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                      {copy.currentPage}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold leading-snug text-on-surface">
                  {activeArticle.title}
                </h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  {activeArticle.summary}
                </p>
                {linkedIntents.length > 0 && (
                  <div className="flex flex-wrap gap-xs pt-xs" data-testid="help-article-tour-links">
                    {linkedIntents.map((intent) => (
                      <button
                        key={intent.id}
                        type="button"
                        onClick={() => {
                          const targetUrl = buildIntentDeepLink(intent, {
                            includeTour: true,
                            branchId,
                            departmentId,
                          })
                          onClose()
                          if (pathname === intent.route && !intent.routeParams) {
                            void startTour(intent.tourId, { force: true, source: 'guide' })
                          } else {
                            navigate(targetUrl)
                          }
                        }}
                        className="inline-flex min-h-[38px] items-center gap-xs rounded-lg bg-primary px-sm py-1.5 text-xs font-bold text-on-primary transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Icon name="play_arrow" size={16} className="no-flip" />
                        <span>
                          {locale === 'ar'
                            ? `افتح وابدأ معايا: ${intent.titleAr}`
                            : `Open & Start: ${intent.titleEn}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeArticle.goal && (
                <section className="rounded-xl border border-primary/20 bg-primary/5 p-sm" data-testid="help-section-goal">
                  <h4 className="mb-xs flex items-center gap-xs text-xs font-bold text-primary">
                    <Icon name="flag" size={16} className="no-flip" />
                    <span>{copy.goal}</span>
                  </h4>
                  <div className="text-sm leading-relaxed text-on-surface [&_strong]:font-bold">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeArticle.goal}</ReactMarkdown>
                  </div>
                </section>
              )}

              {activeArticle.beforeStart && (
                <section className="rounded-xl border border-outline-variant bg-surface-container-low/70 p-sm" data-testid="help-section-before">
                  <h4 className="mb-xs flex items-center gap-xs text-xs font-bold text-on-surface">
                    <Icon name="checklist" size={16} className="text-primary no-flip" />
                    <span>{copy.beforeStart}</span>
                  </h4>
                  <div className="text-xs leading-6 text-on-surface [&_li]:mb-1 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:ps-5">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeArticle.beforeStart}</ReactMarkdown>
                  </div>
                </section>
              )}

              {activeArticle.stepsMarkdown && (
                <section className="space-y-xs" data-testid="help-section-steps">
                  <h4 className="flex items-center gap-xs text-sm font-bold text-on-surface">
                    <Icon name="format_list_numbered" size={18} className="text-primary no-flip" />
                    <span>{copy.steps}</span>
                  </h4>
                  <div className="text-sm leading-7 text-on-surface [&_code]:rounded [&_code]:bg-surface-container [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_li]:mb-1.5 [&_ol]:list-decimal [&_ol]:ps-5 [&_strong]:font-bold [&_strong]:text-on-surface">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeArticle.stepsMarkdown}</ReactMarkdown>
                  </div>
                </section>
              )}

              {activeArticle.verify && (
                <section className="rounded-xl border border-emerald-700/25 bg-emerald-50/70 p-sm" data-testid="help-section-verify">
                  <h4 className="mb-xs flex items-center gap-xs text-xs font-bold text-emerald-900">
                    <Icon name="verified" size={16} className="text-emerald-700 no-flip" />
                    <span>{copy.verify}</span>
                  </h4>
                  <div className="text-xs leading-6 text-emerald-950 [&_li]:mb-1 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:ps-5">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeArticle.verify}</ReactMarkdown>
                  </div>
                </section>
              )}

              {activeArticle.impactWarning && (
                <section
                  className="rounded-xl border border-amber-700/35 bg-amber-50/80 p-sm"
                  data-testid="help-section-impact"
                >
                  <h4 className="mb-xs flex items-center gap-xs text-xs font-bold text-amber-900">
                    <Icon name="report_problem" size={16} className="text-amber-700 no-flip" />
                    <span>{copy.impactWarning}</span>
                  </h4>
                  <div className="text-xs leading-6 text-amber-950 [&_li]:mb-1 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:ps-5">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeArticle.impactWarning}</ReactMarkdown>
                  </div>
                </section>
              )}

              {activeArticle.troubleshooting.length > 0 && (
                <section className="space-y-xs" data-testid="help-section-errors">
                  <h4 className="flex items-center gap-xs text-sm font-bold text-on-surface">
                    <Icon name="warning" size={18} className="text-tertiary no-flip" />
                    <span>{copy.errors}</span>
                  </h4>
                  <ul className="space-y-xs">
                    {activeArticle.troubleshooting.map((item, idx) => (
                      <li
                        key={`${idx}-${item.issue.slice(0, 20)}`}
                        className="rounded-xl border border-outline-variant/80 bg-surface-container-low/60 p-sm text-xs leading-relaxed"
                      >
                        <p className="font-bold text-on-surface">{item.issue}</p>
                        {item.solution && (
                          <div className="mt-1 text-on-surface-variant [&_code]:rounded [&_code]:bg-surface-container [&_code]:px-1 [&_code]:text-[11px] [&_strong]:font-semibold [&_strong]:text-on-surface">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.solution}</ReactMarkdown>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {relatedArticles.length > 0 && (
                <section className="space-y-xs border-t border-outline-variant/70 pt-sm">
                  <h4 className="text-xs font-bold text-on-surface-variant">{copy.related}</h4>
                  <div className="flex flex-wrap gap-xs">
                    {relatedArticles.map((related) => (
                      <button
                        key={related.id}
                        type="button"
                        onClick={() => onSelectArticle(related, 'related')}
                        className="min-h-[40px] rounded-full border border-outline-variant bg-surface-container-low px-sm py-1.5 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary motion-reduce:transition-none"
                      >
                        {related.title}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {activeArticle.updatedAt && (
                <p className="text-[11px] text-on-surface-variant/80">
                  {copy.updatedAt}: <span dir="ltr">{activeArticle.updatedAt}</span>
                </p>
              )}
            </article>
          ) : (
            <section className="space-y-md" data-testid="contextual-help-empty">
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-md text-center">
                <p className="text-sm font-bold text-on-surface">{copy.noArticleTitle}</p>
                <p className="mt-xs text-xs text-on-surface-variant">{copy.noArticleHint}</p>
                <button
                  type="button"
                  onClick={() => searchInputRef.current?.focus()}
                  className="mt-sm inline-flex min-h-[44px] items-center gap-xs rounded-lg bg-primary px-md py-2 text-xs font-bold text-on-primary"
                >
                  <Icon name="search" size={16} className="no-flip" />
                  <span>{copy.searchPlaceholder}</span>
                </button>
              </div>

              {closestArticles.length > 0 && (
                <div className="space-y-xs">
                  <h4 className="text-xs font-bold text-on-surface-variant">{copy.closestArticles}</h4>
                  <ul className="space-y-xs">
                    {closestArticles.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectArticle(item, 'fallback')}
                          className="min-h-[44px] w-full rounded-xl border border-outline-variant/80 bg-surface p-sm text-start transition hover:border-primary/40 hover:bg-primary/5 motion-reduce:transition-none"
                        >
                          <span className="block text-sm font-bold text-on-surface">{item.title}</span>
                          <span className="mt-1 block line-clamp-2 text-xs text-on-surface-variant">
                            {item.summary}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>

        <footer
          className="flex items-center justify-between gap-sm border-t border-outline-variant bg-surface px-md py-2.5"
          style={{ paddingBottom: 'calc(0.625rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <p className="text-[11px] text-on-surface-variant">{copy.allAllowedHint}</p>
          {canOpenFullManual && (
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate('/help/manual')
              }}
              className="min-h-[44px] shrink-0 px-2 text-xs font-bold text-primary hover:underline"
            >
              {copy.openManual}
            </button>
          )}
        </footer>
      </aside>
    </div>
  )
}
