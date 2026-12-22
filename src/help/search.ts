import { normalizeDigits } from '../lib/normalizeDigits'
import type { HelpArticle } from './types'

export function normalizeHelpSearchText(input: string): string {
  return normalizeDigits(input)
    .toLowerCase()
    // Strip Arabic diacritics & tatweel
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '')
    // Normalize alef / ya / taa marbuta variants for forgiving Arabic search
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

export function searchHelpArticles(
  allowedArticles: HelpArticle[],
  rawQuery: string,
): HelpArticle[] {
  const normalizedQuery = normalizeHelpSearchText(rawQuery)
  if (!normalizedQuery) return allowedArticles

  const tokens = normalizedQuery.split(' ').filter(Boolean)

  const scored: Array<{ article: HelpArticle; score: number }> = []
  for (const article of allowedArticles) {
    const titleNorm = normalizeHelpSearchText(article.title)
    const summaryNorm = normalizeHelpSearchText(article.summary)
    const goalNorm = normalizeHelpSearchText(article.goal)
    const routesNorm = normalizeHelpSearchText(article.routes.join(' '))
    const stepsNorm = normalizeHelpSearchText(article.steps.join(' '))
    const errorsNorm = normalizeHelpSearchText(article.errors.join(' '))
    const fullNorm = `${titleNorm} ${summaryNorm} ${goalNorm} ${routesNorm} ${stepsNorm} ${errorsNorm}`

    if (!tokens.every((token) => fullNorm.includes(token))) continue

    let score = 0
    if (titleNorm.includes(normalizedQuery)) score += 100
    if (summaryNorm.includes(normalizedQuery)) score += 40
    if (routesNorm.includes(normalizedQuery)) score += 30
    for (const token of tokens) {
      if (titleNorm.includes(token)) score += 25
      if (summaryNorm.includes(token)) score += 12
      if (goalNorm.includes(token)) score += 8
      if (errorsNorm.includes(token)) score += 6
      if (stepsNorm.includes(token)) score += 4
    }
    scored.push({ article, score })
  }

  return scored
    .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title))
    .map((entry) => entry.article)
}
