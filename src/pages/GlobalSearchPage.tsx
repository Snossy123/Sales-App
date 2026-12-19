import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../api/client'
import { Icon } from '../components/Icon'

type SearchResult = { type: string; section: string; id: number; title: string; field: string; excerpt: string; url: string; updated_at: string | null }
type SearchResponse = { data: SearchResult[]; total: number; page: number; per_page: number; types: { type: string; label: string }[] }

function Excerpt({ value, query }: { value: string; query: string }) {
  const index = value.toLocaleLowerCase().indexOf(query.toLocaleLowerCase())
  if (index < 0) return <>{value}</>
  return <>{value.slice(0, index)}<mark className="rounded bg-primary/20 text-on-surface">{value.slice(index, index + query.length)}</mark>{value.slice(index + query.length)}</>
}

export function GlobalSearchPage() {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim()
  const type = params.get('type') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1)
  const query = useQuery({
    queryKey: ['global-search', q, type, page],
    enabled: q.length >= 2,
    queryFn: async () => {
      const { data } = await api.get<SearchResponse>('/search', { params: { q, type: type || undefined, page }, skipGlobalLoader: true })
      return data
    },
  })
  const response = query.data
  function update(next: Record<string, string>) {
    const copy = new URLSearchParams(params)
    for (const [key, value] of Object.entries(next)) {
      if (value) copy.set(key, value)
      else copy.delete(key)
    }
    setParams(copy)
  }

  return <div className="mx-auto w-full max-w-5xl p-margin">
    <div className="mb-6 flex items-center gap-3"><Icon name="search" className="text-primary" /><div><h1 className="text-2xl font-bold text-on-surface">البحث الشامل</h1><p className="text-sm text-on-surface-variant">العملاء، العقود، الفواتير، المخزون، الموظفون؛ الإدارة حسب صلاحيتك.</p></div></div>
    {q.length < 2 ? <p className="rounded-xl bg-surface p-5 text-on-surface-variant">اكتب حرفين على الأقل في شريط البحث أعلى الصفحة.</p> : <>
      {response && <div className="mb-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => update({ type: '', page: '' })} className={`rounded-full px-4 py-2 text-sm ${!type ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface'}`}>الكل</button>{response.types.map((item) => <button key={item.type} type="button" onClick={() => update({ type: item.type, page: '' })} className={`rounded-full px-4 py-2 text-sm ${type === item.type ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface'}`}>{item.label}</button>)}</div>}
      {query.isPending && <p role="status" className="p-5 text-on-surface-variant">جارٍ البحث...</p>}
      {query.isError && <p role="alert" className="rounded-xl bg-error-container p-5 text-on-error-container">{getErrorMessage(query.error)}</p>}
      {response && <><p className="mb-3 text-sm text-on-surface-variant">{response.total} موضع مطابق لعبارة «{q}»</p>{response.data.length === 0 ? <p className="rounded-xl bg-surface p-5 text-on-surface-variant">لا توجد نتائج مطابقة.</p> : <div className="space-y-3">{response.data.map((item) => <Link key={`${item.type}-${item.id}-${item.field}`} to={item.url} className="block rounded-xl border border-outline-variant bg-surface p-4 transition-colors hover:bg-surface-container"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{item.section}</span><strong className="text-on-surface">{item.title}</strong></div><p className="text-sm text-on-surface-variant"><span className="font-semibold">{item.field}: </span><Excerpt value={item.excerpt} query={q} /></p></Link>)}</div>}
      {response.total > response.per_page && <div className="mt-6 flex items-center justify-center gap-4"><button type="button" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} className="rounded-lg border border-outline-variant px-4 py-2 disabled:opacity-40">السابق</button><span className="text-sm">صفحة {page}</span><button type="button" disabled={page * response.per_page >= response.total} onClick={() => update({ page: String(page + 1) })} className="rounded-lg border border-outline-variant px-4 py-2 disabled:opacity-40">التالي</button></div>}</>}
    </>}
  </div>
}
