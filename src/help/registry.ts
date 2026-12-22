import { parseHelpArticle } from './parser'
import type { HelpArticle, HelpLocale } from './types'

const rawModules = import.meta.glob('./articles/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const allArticles: HelpArticle[] = Object.entries(rawModules)
  .map(([path, source]) => parseHelpArticle(source, path))
  .sort((a, b) => a.id.localeCompare(b.id) || a.locale.localeCompare(b.locale))

const articlesByLocale: Record<HelpLocale, HelpArticle[]> = {
  ar: allArticles.filter((article) => article.locale === 'ar'),
  en: allArticles.filter((article) => article.locale === 'en'),
}

const articlesByKey = new Map<string, HelpArticle>(
  allArticles.map((article) => [`${article.locale}:${article.id}`, article]),
)

export function getAllHelpArticles(locale?: HelpLocale): HelpArticle[] {
  return locale ? articlesByLocale[locale] : allArticles
}

export function getHelpArticleById(id: string, locale: HelpLocale): HelpArticle | undefined {
  return articlesByKey.get(`${locale}:${id}`) ?? articlesByKey.get(`ar:${id}`) ?? articlesByKey.get(`en:${id}`)
}
