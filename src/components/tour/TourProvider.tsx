import type { ReactNode } from 'react'
import 'shepherd.js/dist/css/shepherd.css'
import '../../tours/tour.css'
import { useTourBootstrap, useTourDeepLink } from '../../hooks/usePageTour'

interface TourProviderProps {
  children: ReactNode
}

export function TourProvider({ children }: TourProviderProps) {
  useTourBootstrap()
  useTourDeepLink()
  return children
}
