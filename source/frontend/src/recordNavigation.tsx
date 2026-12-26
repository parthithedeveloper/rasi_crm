import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { modules, type Module } from './api'

function parseRecord(value: string) {
  const [module, id, extra] = value.split('/')
  if (extra !== undefined || !modules.includes(module as Module) || !/^[1-9]\d*$/.test(id || '') || !Number.isSafeInteger(Number(id))) return
  return { module: module as Module, id: Number(id) }
}

export function useRecordNavigation() {
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const direct = parseRecord(location.pathname.slice(1))
  const selected = parseRecord(params.get('record') || '') || direct
  const pathname = direct ? `/${direct.module}` : location.pathname
  const previousPage = Boolean(location.state?.crmRecordOverlay)
  params.delete('record')

  function target(module: Module, id: number) {
    const search = new URLSearchParams(params)
    search.set('record', `${module}/${id}`)
    return { pathname, search: '?' + search.toString(), hash: location.hash }
  }

  const options = { replace: Boolean(selected), state: { crmRecordOverlay: !selected || previousPage } }

  return {
    selected, target, options,
    open: (module: Module, id: number) => navigate(target(module, id), options),
    close: () => {
      if (previousPage) navigate(-1)
      else navigate({ pathname, search: params.toString(), hash: location.hash }, { replace: true })
    },
  }
}

export function RecordLink({ module, id, className, children }: { module: Module; id: number; className?: string; children: ReactNode }) {
  const dialog = useRecordNavigation()
  return <Link to={dialog.target(module, id)} {...dialog.options} className={className}>{children}</Link>
}
