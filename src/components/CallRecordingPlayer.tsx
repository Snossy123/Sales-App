import { useEffect, useState } from 'react'
import { api } from '../api/client'

export function CallRecordingPlayer({ path, className }: { path: string; className?: string }) {
  const [load, setLoad] = useState(false)
  const [result, setResult] = useState<{ path: string; source?: string; error?: boolean }>()

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    void api.get<Blob>(path, { responseType: 'blob', signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(data)
        setResult({ path, source: objectUrl })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ path, error: true })
      })

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [load, path])

  if (result?.path === path && result.source) return <audio aria-label="تسجيل المكالمة" controls className={className} src={result.source} />
  if (result?.path === path && result.error) return <p role="alert" className="text-sm text-error">تعذّر تحميل التسجيل.</p>
  if (load) return <p role="status" className="text-sm">جارٍ تحميل التسجيل…</p>

  return (
    <button type="button" className="text-sm text-primary underline" onClick={() => setLoad(true)}>
      تحميل التسجيل للاستماع
    </button>
  )
}
