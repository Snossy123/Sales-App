import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChatIconButton } from './ChatParts'

export function ChatDialog({ open, onClose, title, children, drawer, busy = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; drawer?: boolean; busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const node = dialog.current
    if (open && node && !node.open) node.showModal()
    if (!open && node?.open) node.close()
  }, [open])

  return createPortal(<dialog ref={dialog} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
    onClick={(event) => { if (!busy && event.target === event.currentTarget) onClose() }}
    className={`chat-dialog fixed w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-black/40 ${drawer ? 'chat-drawer' : 'max-h-[90dvh]'}`}>
    {drawer ? <><h2 id={titleId} className="sr-only">{title}</h2>{children}</> : <div className="flex max-h-[90dvh] flex-col">
      <header className="flex items-center justify-between border-b border-outline-variant px-4 py-2"><h2 id={titleId} className="font-bold">{title}</h2><ChatIconButton icon="close" label="إغلاق" disabled={busy} onClick={onClose} /></header>
      {children}
    </div>}
  </dialog>, document.body)
}
