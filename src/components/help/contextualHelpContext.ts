import { createContext, useContext } from 'react'

export interface ContextualHelpContextValue {
  openArticle: (articleId: string) => void
  openSearch: (query?: string) => void
  close: () => void
}

const noop = () => {}

export const ContextualHelpContext = createContext<ContextualHelpContextValue>({
  openArticle: noop,
  openSearch: noop,
  close: noop,
})

export function useContextualHelp(): ContextualHelpContextValue {
  return useContext(ContextualHelpContext)
}
