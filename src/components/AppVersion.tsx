import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'

interface MetaVersionResponse {
  version?: string
  api?: string
  build_sha?: string | null
  deployed_at?: string | null
  name?: string
}

const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : (import.meta.env.VITE_APP_VERSION ?? 'dev')
const BUILD_SHA =
  typeof __BUILD_SHA__ !== 'undefined' ? __BUILD_SHA__ : (import.meta.env.VITE_BUILD_SHA ?? 'local')
const BUILD_TIME =
  typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : (import.meta.env.VITE_BUILD_TIME ?? '')

function formatBuildDate(raw?: string | null): string | null {
  if (!raw) return null
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toISOString().slice(0, 16).replace('T', ' ')
}

export function AppVersion({ className = '' }: { className?: string }) {
  const meta = useQuery({
    queryKey: ['app-meta-version'],
    queryFn: async () => {
      const { data } = await api.get<MetaVersionResponse>('/meta/version', {
        skipGlobalLoader: true,
      })
      return data
    },
    retry: false,
    staleTime: 60 * 60 * 1000,
  })

  const apiVersion = meta.data?.version ?? meta.data?.api
  const apiSha = meta.data?.build_sha
  const frontendDate = formatBuildDate(BUILD_TIME)
  const apiDate = formatBuildDate(meta.data?.deployed_at)

  const frontendPart = `الواجهة ${APP_VERSION} (${BUILD_SHA}${frontendDate ? ` · ${frontendDate}` : ''})`
  const apiPart = apiVersion
    ? ` · API ${apiVersion}${apiSha || apiDate ? ` (${[apiSha, apiDate].filter(Boolean).join(' · ')})` : ''}`
    : ''

  return (
    <p
      className={`px-md pb-sm text-center text-[10px] text-on-surface-variant/80 ${className}`.trim()}
      dir="ltr"
      title={`Build ${BUILD_SHA}${frontendDate ? ` at ${frontendDate} UTC` : ''}${apiDate ? ` | API deployed ${apiDate} UTC` : ''}`}
    >
      {frontendPart}
      {apiPart}
    </p>
  )
}
