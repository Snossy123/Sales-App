import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from './Icon'

export function GlobalSearchBox() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (query.trim().length < 2) return
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
    setOpen(false)
  }

  return (
    <div className="relative min-w-0 flex-1 max-w-md">
      <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-surface-container md:hidden" aria-label="فتح البحث الشامل" onClick={() => setOpen((value) => !value)}><Icon name="search" /></button>
      <form onSubmit={submit} className={`${open ? 'absolute top-12 right-0 z-50 flex w-[min(85vw,24rem)] shadow-lg' : 'hidden'} md:flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2`}>
        <Icon name="search" size={20} className="text-primary" />
        <input aria-label="البحث في السيستم" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="العملاء، العقود، الفواتير، المخزون، الموظفون؛ الإدارة حسب صلاحيتك" className="w-full min-w-0 bg-transparent text-sm text-on-surface outline-none" title="العملاء، العقود، الفواتير، المخزون، الموظفون؛ الإدارة حسب صلاحيتك" />
        <button type="submit" disabled={query.trim().length < 2} className="text-xs font-bold text-primary disabled:opacity-40">بحث</button>
      </form>
    </div>
  )
}
