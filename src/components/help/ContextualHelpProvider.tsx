import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  filterAccessibleHelpArticles,
  getRelatedHelpArticles,
  isContextualHelpEnabled,
  resolveDefaultHelpLocale,
} from '../../help/access'
import { findBestArticleForRoute, findClosestSectionArticles } from '../../help/matcher'
import { getAllHelpArticles } from '../../help/registry'
import { searchHelpArticles } from '../../help/search'
import { emitHelpTelemetry } from '../../help/telemetry'
import type { HelpAccessContext, HelpArticle, HelpLocale } from '../../help/types'
import { userHasPermission } from '../../lib/access'
import { canAccessRoute } from '../../lib/permissions'
import { useAuthStore } from '../../stores/authStore'
import { useContextStore } from '../../stores/contextStore'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { ContextualHelpButton } from './ContextualHelpButton'
import { ContextualHelpContext } from './contextualHelpContext'
import { ContextualHelpDrawer } from './ContextualHelpDrawer'

const HELP_LOCALE_STORAGE_KEY = 'gps-contextual-help-locale'

function readStoredLocale(): HelpLocale | null {
  try {
    const value = localStorage.getItem(HELP_LOCALE_STORAGE_KEY)
    return value === 'ar' || value === 'en' ? value : null
  } catch {
    return null
  }
}

function storeLocale(locale: HelpLocale): void {
  try {
    localStorage.setItem(HELP_LOCALE_STORAGE_KEY, locale)
  } catch {
    // Ignore storage unavailability (private browsing / restricted sandboxes).
  }
}

export function ContextualHelpProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const departments = useContextStore((s) => s.departments)
  const organization = useOrgSettingsStore((s) => s.organization)
  const general = useOrgSettingsStore((s) => s.general)

  const enabledModules = organization?.enabled_modules ?? user?.organization?.enabled_modules
  const accessContext = useMemo<HelpAccessContext>(
    () => ({
      user,
      departmentId,
      departments,
      enabledModules,
      general,
    }),
    [user, departmentId, departments, enabledModules, general],
  )

  const enabled = Boolean(user) && isContextualHelpEnabled(accessContext)
  const [open, setOpen] = useState(false)
  const [manualLocale, setManualLocale] = useState<HelpLocale | null>(() => readStoredLocale())
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null)
  const [prevPathname, setPrevPathname] = useState(location.pathname)

  const triggerButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const savedWindowScrollRef = useRef<{ x: number; y: number } | null>(null)
  const wasOpenRef = useRef(false)

  if (prevPathname !== location.pathname) {
    setPrevPathname(location.pathname)
    setSelectedArticleId(null)
    setSearchQuery('')
  }

  const locale: HelpLocale = manualLocale ?? resolveDefaultHelpLocale(general)

  const allowedArticles = useMemo(() => {
    if (!enabled) return []
    return filterAccessibleHelpArticles(getAllHelpArticles(locale), accessContext)
  }, [enabled, locale, accessContext])

  const routeMatch = useMemo(
    () => findBestArticleForRoute(allowedArticles, location.pathname),
    [allowedArticles, location.pathname],
  )

  const activeArticle = useMemo<HelpArticle | null>(() => {
    if (selectedArticleId) {
      const found = allowedArticles.find((article) => article.id === selectedArticleId)
      if (found) return found
    }
    return routeMatch?.article ?? null
  }, [allowedArticles, routeMatch, selectedArticleId])

  const relatedArticles = useMemo(
    () => (activeArticle ? getRelatedHelpArticles(activeArticle, allowedArticles) : []),
    [activeArticle, allowedArticles],
  )

  const closestArticles = useMemo(
    () =>
      routeMatch || activeArticle
        ? []
        : findClosestSectionArticles(allowedArticles, location.pathname, 4),
    [routeMatch, activeArticle, allowedArticles, location.pathname],
  )

  const searchResults = useMemo(
    () => searchHelpArticles(allowedArticles, searchQuery),
    [allowedArticles, searchQuery],
  )

  const canOpenFullManual = useMemo(
    () =>
      canAccessRoute('/help/manual', user, {
        departmentId,
        departments,
        enabledModules,
      }),
    [user, departmentId, departments, enabledModules],
  )

  // Fail-closed: coverage report requires explicit `system.settings.manage` permission.
  const canViewCoverage = useMemo(
    () => userHasPermission(user, 'system.settings.manage'),
    [user],
  )

  const restoreFocusAndScroll = useCallback(() => {
    const target = previousFocusRef.current
    const savedScroll = savedWindowScrollRef.current
    previousFocusRef.current = null
    savedWindowScrollRef.current = null

    if (target && target.isConnected) {
      target.focus({ preventScroll: true })
    } else {
      triggerButtonRef.current?.focus({ preventScroll: true })
    }
    if (savedScroll && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ left: savedScroll.x, top: savedScroll.y })
    }
  }, [])

  const closeDrawer = useCallback(() => {
    setOpen(false)
  }, [])

  useEffect(() => {
    if (wasOpenRef.current && !open) {
      restoreFocusAndScroll()
    }
    wasOpenRef.current = open
  }, [open, restoreFocusAndScroll])

  const captureFocusAndScroll = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement
    } else {
      previousFocusRef.current = triggerButtonRef.current
    }
    if (typeof window !== 'undefined') {
      savedWindowScrollRef.current = { x: window.scrollX ?? 0, y: window.scrollY ?? 0 }
    }
  }, [])

  const openDrawer = useCallback(() => {
    captureFocusAndScroll()
    setOpen(true)
    emitHelpTelemetry({
      type: 'help_open',
      routePattern: routeMatch?.pattern ?? null,
      locale,
      found: Boolean(routeMatch),
    })
    if (!routeMatch) {
      emitHelpTelemetry({
        type: 'help_missing_route',
        routePattern: location.pathname.split('?')[0] || '/',
        locale,
      })
    } else {
      emitHelpTelemetry({
        type: 'help_article_view',
        articleId: routeMatch.article.id,
        locale,
        source: 'route',
      })
    }
  }, [captureFocusAndScroll, location.pathname, locale, routeMatch])

  const openArticle = useCallback(
    (articleId: string) => {
      if (!enabled) return
      const found = allowedArticles.find((article) => article.id === articleId)
      if (!found) return
      captureFocusAndScroll()
      setSearchQuery('')
      setSelectedArticleId(found.id)
      setOpen(true)
      emitHelpTelemetry({
        type: 'help_article_view',
        articleId: found.id,
        locale,
        source: 'related',
      })
    },
    [allowedArticles, captureFocusAndScroll, enabled, locale],
  )

  const openSearch = useCallback(
    (query = '') => {
      if (!enabled) return
      captureFocusAndScroll()
      setSelectedArticleId(null)
      setSearchQuery(query)
      setOpen(true)
    },
    [captureFocusAndScroll, enabled],
  )

  const contextValue = useMemo(
    () => ({
      openArticle,
      openSearch,
      close: closeDrawer,
    }),
    [openArticle, openSearch, closeDrawer],
  )

  const toggleDrawer = useCallback(() => {
    if (open) closeDrawer()
    else openDrawer()
  }, [closeDrawer, open, openDrawer])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDrawer()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, closeDrawer])

  const handleLocaleChange = useCallback((next: HelpLocale) => {
    setManualLocale(next)
    storeLocale(next)
    emitHelpTelemetry({ type: 'help_locale_change', locale: next })
  }, [])

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value)
      if (value.trim()) {
        const count = searchHelpArticles(allowedArticles, value).length
        emitHelpTelemetry({
          type: 'help_search',
          locale,
          queryLength: value.trim().length,
          resultCount: count,
        })
      }
    },
    [allowedArticles, locale],
  )

  const handleSelectArticle = useCallback(
    (article: HelpArticle, source: 'search' | 'related' | 'fallback') => {
      setSelectedArticleId(article.id)
      setSearchQuery('')
      emitHelpTelemetry({
        type: 'help_article_view',
        articleId: article.id,
        locale,
        source,
      })
    },
    [locale],
  )

  if (!enabled) {
    return (
      <ContextualHelpContext.Provider value={contextValue}>
        {children}
      </ContextualHelpContext.Provider>
    )
  }

  return (
    <ContextualHelpContext.Provider value={contextValue}>
      {children}
      <ContextualHelpButton
        open={open}
        locale={locale}
        pathname={location.pathname}
        onToggle={toggleDrawer}
        buttonRef={triggerButtonRef}
      />
      <ContextualHelpDrawer
        open={open}
        locale={locale}
        pathname={location.pathname}
        matchedArticle={routeMatch?.article ?? null}
        activeArticle={activeArticle}
        relatedArticles={relatedArticles}
        closestArticles={closestArticles}
        searchQuery={searchQuery}
        searchResults={searchResults}
        canOpenFullManual={canOpenFullManual}
        canViewCoverage={canViewCoverage}
        onLocaleChange={handleLocaleChange}
        onSearchChange={handleSearchChange}
        onSelectArticle={handleSelectArticle}
        onBackToCurrentPage={() => setSelectedArticleId(null)}
        onClose={closeDrawer}
      />
    </ContextualHelpContext.Provider>
  )
}
