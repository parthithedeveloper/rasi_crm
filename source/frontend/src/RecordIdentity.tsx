import type { ReactNode } from 'react'
import { ArrowUpRight, BriefcaseBusiness } from 'lucide-react'
import { recordName, type Module, type RecordItem } from './api'
import { RecordLink } from './recordNavigation'

export function Initials({ name, compact = false }: { name: string; compact?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toLocaleUpperCase()
  const tone = Array.from(name).reduce((sum, letter) => sum + (letter.codePointAt(0) ?? 0), 0) % 5
  return <span className={`record-avatar avatar-tone-${tone}${compact ? ' avatar-compact' : ''}`} aria-hidden="true">{initials || '–'}</span>
}

export function RecordIdentity({ record, module, secondary }: { record: RecordItem; module: Module; secondary?: ReactNode }) {
  const name = recordName(record)
  return <div className="record-identity">
    {module === 'opportunities'
      ? <span className="record-avatar deal-avatar" aria-hidden="true"><BriefcaseBusiness size={18} /></span>
      : <Initials name={name} />}
    <div className="identity-copy">
      <RecordLink className="identity-link" module={module} id={record.id}>{name}<ArrowUpRight size={14} aria-hidden="true" /></RecordLink>
      {secondary && <small>{secondary}</small>}
    </div>
  </div>
}
