import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'

const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? 'dev'

export function AppVersion() {
  const health = useQuery({
    queryKey: ['app-health-version'],
    queryFn: async () => {
      const { data } = await api.get<{ version?: string; app_version?: string }>('/health')
      return data
    },
    retry: false,
    staleTime: 60 * 60 * 1000,
  })
  const apiVersion = health.data?.version ?? health.data?.app_version

  return (
    <p className="px-md pb-sm text-center text-[10px] text-on-surface-variant/80" dir="ltr">
      الواجهة {APP_VERSION}
      {apiVersion ? ` · API ${apiVersion}` : ''}
    </p>
  )
}
