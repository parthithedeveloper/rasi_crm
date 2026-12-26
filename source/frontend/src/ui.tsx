import { cloneElement, createContext, useContext, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Search, X } from 'lucide-react'
import { errorText, type PageMeta } from './api'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="loading" role="status"><span className="spinner" />{label}</div>
}

export function Skeleton() {
  return <div className="card skeleton" role="status" aria-label="Loading records">
    {Array.from({ length: 5 }, (_, index) => <div key={index} />)}
  </div>
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="error" role="alert"><AlertCircle size={17} /> <span>{errorText(error)}</span>
    {retry && <button className="button small" type="button" onClick={retry}>Retry</button>}
  </div>
}

export function Empty({ label = 'No records found' }: { label?: string }) {
  return <div className="empty"><Inbox size={27} /><strong>{label}</strong></div>
}

export function Field({ label, children, wide }: { label: string; children: ReactElement<{ id?: string }>; wide?: boolean }) {
  const id = useId()
  return <div className={wide ? 'field wide' : 'field'}><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>
}

export function Badge({ label, slug = '' }: { label: string; slug?: string }) {
  return <span className={`badge badge-${slug}`}>{label}</span>
}

export function PageTitle({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children && <div className="actions">{children}</div>}
  </div>
}

export function SearchInput({ value, setValue, label }: { value: string; setValue: (value: string) => void; label: string }) {
  return <label className="search-input"><Search size={17} /><input type="search" aria-label={label} placeholder={label} value={value} onChange={e => setValue(e.target.value)} /></label>
}

export function FilterPanel({ children }: { children: ReactNode }) {
  return <div className="filters">{children}</div>
}

export function DataTable<T>({ items, columns, keyFor, label, onRowClick }: {
  items: T[]; columns: { name: string; render: (item: T) => ReactNode }[]
  keyFor: (item: T) => string | number; label: string; onRowClick?: (item: T) => void;
}) {
  if (!items.length) return <Empty />
  return <div className="table-wrap"><table aria-label={label}>
    <thead><tr>{columns.map(column => <th scope="col" key={column.name}>{column.name}</th>)}</tr></thead>
    <tbody>{items.map(item => <tr key={keyFor(item)} className={onRowClick ? 'record-row' : undefined}
      onClick={onRowClick ? event => {
        if (event.target instanceof Element && !event.target.closest('a, button, input, select, textarea') && !window.getSelection()?.toString()) {
          onRowClick(item)
        }
      } : undefined}>
      {columns.map(column => <td key={column.name}><span className="mobile-label" aria-hidden="true">{column.name}</span>{column.render(item)}</td>)}
    </tr>)}</tbody>
  </table></div>
}

export function Pagination({ meta, setPage }: { meta?: PageMeta; setPage: (page: number) => void }) {
  if (!meta || !meta.total) return null
  const first = (meta.current_page - 1) * meta.per_page + 1
  const last = Math.min(meta.current_page * meta.per_page, meta.total)
  return <div className="pagination" aria-label="Pagination">
    <span>{first}–{last} of {meta.total}</span>
    <div className="actions">
      <button className="button small icon-only" aria-label="Previous page" disabled={meta.current_page <= 1} onClick={() => setPage(meta.current_page - 1)}><ChevronLeft size={17} /></button>
      <span>Page {meta.current_page} / {meta.last_page}</span>
      <button className="button small icon-only" aria-label="Next page" disabled={meta.current_page >= meta.last_page} onClick={() => setPage(meta.current_page + 1)}><ChevronRight size={17} /></button>
    </div>
  </div>
}

export function Modal({ title, close, children, busy, drawer, className }: {
  title: string; close: () => void; children: ReactNode; busy?: boolean; drawer?: boolean; className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const node = dialog.current
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    node?.showModal()
    return () => {
      node?.close()
      trigger?.focus()
    }
  }, [])
  return <dialog ref={dialog} className={drawer ? 'drawer-dialog' : className} aria-labelledby={heading} onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="modal-header"><h2 id={heading}>{title}</h2><button className="button icon-only" aria-label="Close dialog" disabled={busy} onClick={close}><X size={18} /></button></div>
    {children}
  </dialog>
}

export function Confirm({ title, text, confirmLabel, busy, error, close, confirm, destructive = false, typeWord }: {
  title: string; text: string; confirmLabel: string; busy: boolean; error: unknown; close: () => void;
  confirm: () => void; destructive?: boolean; typeWord?: string;
}) {
  const [word, setWord] = useState('')
  return <Modal title={title} close={close} busy={busy}>
    <form className="modal-body" onSubmit={e => { e.preventDefault(); confirm() }}>
      <p>{text}</p>
      {typeWord && <Field label={`Type ${typeWord} to confirm`}><input autoComplete="off" value={word} onChange={e => setWord(e.target.value)} /></Field>}
      {Boolean(error) && <ErrorState error={error} />}
      <div className="modal-actions"><button className="button" type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className={`button ${destructive ? 'danger' : 'primary'}`} disabled={busy || Boolean(typeWord && word !== typeWord)}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </form>
  </Modal>
}

const ToastContext = createContext<(message: string) => void>(() => {})
export function useToast() { return useContext(ToastContext) }
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])
  return <ToastContext.Provider value={setToast}>
    {children}
    <div className="toast-region" role="status">{toast && <div className="toast">{toast}<button className="icon-only" aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button></div>}</div>
  </ToastContext.Provider>
}
