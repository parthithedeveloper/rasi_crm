import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Initials, RecordIdentity } from './RecordIdentity'
import { RecordLink, useRecordNavigation } from './recordNavigation'
import { Columns3, GripVertical, List, Pencil, Plus, RotateCcw, Trash2, UserRoundCheck } from 'lucide-react'
import { actionLabels, currency, dateLabel, get, invalidateCrm, recordName, send, useReference, type History, type Module, type OpportunityStage, type Option, type RecordItem, type Reference } from './api'
import { Badge, Confirm, DataTable, Empty, ErrorState, Field, FilterPanel, Loading, Modal, PageTitle, Pagination, SearchInput, Skeleton, useToast } from './ui'

export const labels = {
  leads: { plural: 'Leads', singular: 'Lead', description: 'Capture, qualify, and convert sales prospects.' },
  contacts: { plural: 'Contacts', singular: 'Contact', description: 'Manage the people and companies you work with.' },
  opportunities: { plural: 'Opportunities', singular: 'Opportunity', description: 'Manage active deals and track your sales pipeline.' },
}

type FieldSpec = { key: string; label: string; type?: string; required?: boolean; options?: keyof Omit<Reference, 'settings'>; related?: Module }
const person: FieldSpec[] = [
  { key: 'first_name', label: 'First name', required: true }, { key: 'last_name', label: 'Last name', required: true },
  { key: 'email', label: 'Email', type: 'email' }, { key: 'phone', label: 'Phone number', type: 'tel' },
  { key: 'alternate_phone', label: 'Alternate phone number', type: 'tel' }, { key: 'job_title', label: 'Job title' },
  { key: 'company_name', label: 'Company name' }, { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' }, { key: 'state', label: 'State' }, { key: 'country', label: 'Country' },
]
const owner: FieldSpec = { key: 'assigned_user_id', label: 'Assigned user', options: 'assignees' }
const description: FieldSpec = { key: 'description', label: 'Description', type: 'textarea' }
const fields: Record<Module, FieldSpec[]> = {
  leads: [
    ...person.slice(0, 7), { key: 'lead_status_id', label: 'Lead status', options: 'lead_statuses', required: true },
    { key: 'lead_source_id', label: 'Lead source', options: 'lead_sources', required: true },
    { key: 'estimated_value', label: 'Estimated value', type: 'money' }, owner, ...person.slice(7), description,
  ],
  contacts: [...person, owner, { key: 'source_lead_id', label: 'Source lead', related: 'leads' }, description],
  opportunities: [
    { key: 'name', label: 'Opportunity name', required: true }, { key: 'company_name', label: 'Company name' },
    { key: 'contact_id', label: 'Related contact', related: 'contacts' }, { key: 'lead_id', label: 'Related lead', related: 'leads' },
    { key: 'expected_revenue', label: 'Expected revenue', type: 'money' }, { key: 'probability', label: 'Probability (%)', type: 'number' },
    { key: 'expected_closing_date', label: 'Expected closing date', type: 'date' },
    { key: 'opportunity_stage_id', label: 'Opportunity stage', options: 'opportunity_stages', required: true }, owner,
    { key: 'lost_reason', label: 'Lost reason', type: 'textarea' }, description,
  ],
}
const stateKey = (module: Module) => module === 'leads' ? 'lead_status_id' : 'opportunity_stage_id'

function StateBadge({ record, module, reference }: { record: RecordItem; module: Module; reference?: Reference }) {
  const choices = module === 'leads' ? reference?.lead_statuses : reference?.opportunity_stages
  const option = choices?.find(item => item.id === record[stateKey(module)])
  return option ? <Badge label={option.name} slug={option.slug} /> : <span>—</span>
}

function recordPath(module: Module, id?: number) { return `/${module}${id ? '/' + id : ''}` }

function RelationSelect({ module, label, name, value }: { module: Module; label: string; name: string; value?: number }) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(value || 0)
  const list = useQuery({
    queryKey: [module, 'lookup', search],
    queryFn: () => get<RecordItem[]>(recordPath(module), { search, per_page: 15 }),
  })
  const current = useQuery({
    queryKey: [module, 'detail', selected],
    queryFn: () => get<RecordItem>(recordPath(module, selected)),
    enabled: Boolean(selected && !list.data?.data.some(item => item.id === selected)),
  })
  const options = list.data?.data || []
  return <div className="relation-control">
    <Field label={label}><select name={selected || value ? name : undefined} value={selected || ''} onChange={e => setSelected(Number(e.target.value))}>
      <option value="">None</option>
      {selected > 0 && !options.some(item => item.id === selected) && <option value={selected}>{current.data ? recordName(current.data.data) : `Record ${selected}`}</option>}
      {options.map(item => <option key={item.id} value={item.id}>{recordName(item)}</option>)}
    </select></Field>
    <SearchInput value={search} setValue={setSearch} label={`Find ${labels[module].plural.toLowerCase()}`} />
    {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
  </div>
}

function RecordForm({ module, record, reference, close }: { module: Module; record?: RecordItem; reference: Reference; close: () => void }) {
  const toast = useToast()
  const [stage, setStage] = useState(Number(record?.opportunity_stage_id ?? reference.opportunity_stages.find(stage => stage.slug === 'prospecting')?.id))
  const lost = reference.opportunity_stages.find(option => option.id === stage)?.slug === 'closed-lost'
  const mutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => send(record ? 'patch' : 'post', recordPath(module, record?.id), values),
    onSuccess: async result => { toast(result.message); close(); await invalidateCrm() },
  })
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data: Record<string, unknown> = {}
    for (const [key, raw] of new FormData(event.currentTarget)) {
      const value = String(raw).trim()
      if (key === 'assigned_user_id' && !value) continue
      if (['estimated_value', 'expected_revenue', 'probability'].includes(key)) {
        if (value) data[key] = value
      } else {
        data[key] = value || null
      }
    }
    mutation.mutate(data)
  }
  return <Modal title={`${record ? 'Edit' : 'New'} ${labels[module].singular.toLowerCase()}`} close={close} busy={mutation.isPending}>
    <form className="modal-body" onSubmit={save}>
      <div className="form-grid">{fields[module].map(field => {
        const { key, label, type, required } = field
        const value = String(record?.[key] ?? '')
        if (field.related) return <RelationSelect key={key} label={label} name={key} module={field.related} value={Number(record?.[key])} />
        if (field.options) {
          const options = reference[field.options].filter(option => option.slug !== 'converted' || Boolean(record?.converted_at))
          const isStage = key === 'opportunity_stage_id'
          return <Field label={label} key={key}><select name={key} required={required}
            {...(isStage ? { value: stage, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setStage(Number(event.target.value)) } : { defaultValue: value || (required ? options[0]?.id : '') })}
            disabled={key === 'lead_status_id' && Boolean(record?.converted_at)}>
            {!required && <option value="">{record ? 'Keep current assignment' : 'Assign to me'}</option>}
            {key === 'assigned_user_id' && value && !options.some(item => String(item.id) === value) && <option value={value}>{record?.assignee?.name || 'Current assignee'}</option>}
            {options.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
          </select></Field>
        }
        if (key === 'lost_reason' && !lost) return null
        return <Field label={label} key={key} wide={type === 'textarea'}>{type === 'textarea'
          ? <textarea name={key} rows={3} defaultValue={value} required={key === 'lost_reason'} maxLength={key === 'lost_reason' ? 4000 : 10000} />
          : <input name={key} type={type === 'money' ? 'number' : type || 'text'} required={required} defaultValue={value}
            min={type === 'number' || type === 'money' ? 0 : undefined} max={type === 'number' ? 100 : type === 'money' ? 9999999999999.99 : undefined}
            step={type === 'money' ? '0.01' : undefined} />}</Field>
      })}</div>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button" type="button" disabled={mutation.isPending} onClick={close}>Cancel</button>
        <button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save record'}</button></div>
    </form>
  </Modal>
}

function useRecords(module: Module, params: Record<string, unknown>, key = 'list', enabled = true) {
  return useQuery({ queryKey: [module, key, params], queryFn: () => get<RecordItem[]>(recordPath(module), params), enabled })
}

function KanbanColumn({ stage, filters, reference, dragged, hovered, setDragged, setHovered, move, editMove, busy }: {
  stage: OpportunityStage; filters: Record<string, unknown>; reference: Reference; dragged?: RecordItem; hovered?: number;
  setDragged: (item?: RecordItem) => void; setHovered: (id?: number) => void;
  move: (item: RecordItem, stage: OpportunityStage) => void; editMove: (item: RecordItem) => void; busy: boolean;
}) {
  const [page, setPage] = useState(1)
  const list = useRecords('opportunities', { ...filters, opportunity_stage_id: stage.id, page, per_page: 8 }, 'kanban')
  const lastPage = list.data?.meta?.last_page
  useEffect(() => {
    if (lastPage && page > lastPage) setPage(lastPage)
  }, [lastPage, page])
  const canDrop = dragged && dragged.opportunity_stage_id !== stage.id && !busy

  return <section className={`kanban-column ${canDrop && hovered === stage.id ? 'kanban-drop-target' : ''}`}
    aria-label={stage.name}
    onDragOver={event => {
      if (canDrop) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setHovered(stage.id) }
      else setHovered(undefined)
    }}
    onDrop={event => {
      event.preventDefault()
      if (canDrop) move(dragged, stage)
      setDragged(undefined)
      setHovered(undefined)
    }}>
    <header className="kanban-heading">
      <div className="section-head"><Badge label={stage.name} slug={stage.slug} /><strong aria-label="Opportunity count">{list.data?.meta?.total ?? '–'}</strong></div>
      {stage.description && <p>{stage.description}</p>}
    </header>
    <div className="kanban-cards">
      {list.isPending && <Loading />}
      {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
      {list.data?.data.map(item => <article key={item.id} className={`card kanban-card ${dragged?.id === item.id ? 'kanban-dragging' : ''}`}
        draggable={!busy}
        onDragStart={event => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', String(item.id))
          setDragged(item)
        }}
        onDragEnd={() => { setDragged(undefined); setHovered(undefined) }}>
        <div className="kanban-card-title">
          <RecordLink module="opportunities" id={item.id}>{recordName(item)}</RecordLink>
          <GripVertical size={16} aria-hidden="true" />
        </div>
        {item.company_name && <small>{String(item.company_name)}</small>}
        <strong>{currency(String(item.expected_revenue || 0), reference.settings)}</strong>
        <div className="kanban-card-footer">
          {item.assignee && <small>{item.assignee.name}</small>}
          <button className="button small" disabled={busy} onClick={() => editMove(item)}>Move</button>
        </div>
      </article>)}
      {list.data && !list.data.data.length && <Empty label="No opportunities" />}
      <Pagination meta={list.data?.meta} setPage={setPage} />
    </div>
  </section>
}

function KanbanBoard({ filters, reference }: { filters: Record<string, unknown>; reference: Reference }) {
  const [dragged, setDragged] = useState<RecordItem>()
  const [hovered, setHovered] = useState<number>()
  const [change, setChange] = useState<{ record: RecordItem; stage?: number }>()
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: ({ id, stage }: { id: number; stage: number }) =>
      send('patch', recordPath('opportunities', id) + '/stage', { opportunity_stage_id: stage }),
    onSuccess: async result => { await invalidateCrm(); toast(result.message) },
  })

  function move(item: RecordItem, stage: OpportunityStage) {
    mutation.reset()
    if (stage.slug === 'closed-lost') setChange({ record: item, stage: stage.id })
    else mutation.mutate({ id: item.id, stage: stage.id })
  }

  return <>
    {mutation.isError && <div className="kanban-feedback"><ErrorState error={mutation.error} /></div>}
    {mutation.isPending && <Loading label="Moving opportunity…" />}
    <div className="kanban" role="region" aria-label="Opportunity pipeline" tabIndex={0}>
      {reference.opportunity_stages.map(stage => <KanbanColumn key={stage.id + ':' + JSON.stringify(filters)}
        stage={stage} filters={filters} reference={reference} dragged={dragged} hovered={hovered}
        setDragged={setDragged} setHovered={setHovered} move={move} busy={mutation.isPending}
        editMove={record => setChange({ record })} />)}
    </div>
    {change && <StageForm record={change.record} initialStage={change.stage} reference={reference} close={() => setChange(undefined)} />}
  </>
}

function recordColumns(module: Module, reference?: Reference) {
  const name = { name: 'Name', render: (item: RecordItem) => <RecordIdentity module={module} record={item}
    secondary={String((module === 'leads' ? item.email : module === 'contacts' ? item.job_title : item.company_name) || '')} /> }
  const company = { name: 'Company', render: (item: RecordItem) => <div className="directory-cell">
    <span>{String(item.company_name || '—')}</span>{item.city && <small>{String(item.city)}</small>}
  </div> }
  const state = { name: module === 'leads' ? 'Status' : 'Stage', render: (item: RecordItem) =>
    <StateBadge record={item} module={module} reference={reference} /> }
  const owner = { name: 'Assigned to', render: (item: RecordItem) => item.assignee
    ? <div className="record-owner"><Initials name={item.assignee.name} compact /><span>{item.assignee.name}</span></div>
    : '—' }
  const created = { name: 'Created', render: (item: RecordItem) =>
    <time className="directory-date" dateTime={item.created_at}>{dateLabel(item.created_at, reference?.settings)}</time> }

  if (module === 'leads') return [name, company, state, {
    name: 'Source', render: (item: RecordItem) => reference?.lead_sources.find(source => source.id === item.lead_source_id)?.name || '—',
  }, owner, created]
  if (module === 'contacts') return [name, company, {
    name: 'Contact details', render: (item: RecordItem) => <div className="directory-cell">
      <span>{String(item.email || item.phone || '—')}</span>{item.email && item.phone && <small>{String(item.phone)}</small>}
    </div>,
  }, owner, created]
  return [name, state, {
    name: 'Expected revenue', render: (item: RecordItem) =>
      <strong className="directory-amount">{currency(String(item.expected_revenue || 0), reference?.settings)}</strong>,
  }, {
    name: 'Probability', render: (item: RecordItem) => {
      const chance = Number(item.probability ?? 0)
      return <div className="directory-probability"><span>{chance}%</span><progress aria-label="Deal probability" max={100} value={chance} /></div>
    },
  }, owner, {
    name: 'Expected close', render: (item: RecordItem) => item.expected_closing_date
      ? <time className="directory-date" dateTime={String(item.expected_closing_date)}>{dateLabel(String(item.expected_closing_date), reference?.settings)}</time>
      : '—',
  }]
}

export function Records({ module }: { module: Module }) {
  const [create, setCreate] = useState(false)
  const [params, setParams] = useSearchParams()
  const { open } = useRecordNavigation()
  const kanban = module === 'opportunities' && params.get('view') === 'kanban'
  function setKanban(board: boolean) {
    const next = new URLSearchParams(params)
    if (board) next.set('view', 'kanban')
    else next.delete('view')
    setParams(next, { replace: true })
  }
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [ownerId, setOwner] = useState('')
  const [city, setCity] = useState('')
  const [order, setOrder] = useState('created_at:desc')
  const [page, setPage] = useState(1)
  const [sort, direction] = order.split(':')
  const reference = useReference()
  const ref = reference.data
  const filters = { search, sort, direction, assigned_user_id: ownerId || undefined }
  const list = useRecords(module, { ...filters, page,
    ...(module !== 'contacts' ? { [stateKey(module)]: status || undefined } : { city: city || undefined }),
    ...(module === 'leads' ? { lead_source_id: source || undefined } : {}),
  }, 'list', !kanban)
  const updateFilter = (setter: (value: string) => void) => (value: string) => { setter(value); setPage(1) }
  const activeFilters = Boolean(search || ownerId || (module === 'contacts' ? city : !kanban && status) || source || order !== 'created_at:desc')
  function resetFilters() {
    setSearch('')
    setStatus('')
    setSource('')
    setOwner('')
    setCity('')
    setOrder('created_at:desc')
    setPage(1)
  }
  const statuses = module === 'leads' ? ref?.lead_statuses : ref?.opportunity_stages
  const filter = (label: string, choices: Option[] | undefined, value: string, change: (value: string) => void) =>
    <select aria-label={label} value={value} onChange={event => updateFilter(change)(event.target.value)}>
      <option value="">{label}</option>{choices?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
    </select>

  return <>
    <PageTitle title={labels[module].plural} description={labels[module].description}>
      {module === 'opportunities' && <div className="segments">
        <button className="button" aria-pressed={!kanban} onClick={() => setKanban(false)}><List size={17} />List</button>
        <button className="button" aria-pressed={kanban} onClick={() => setKanban(true)}><Columns3 size={17} />Kanban</button>
      </div>}
      <button className="button primary" disabled={!ref} onClick={() => setCreate(true)}><Plus size={17} />New {labels[module].singular.toLowerCase()}</button>
    </PageTitle>
    {reference.isError && <ErrorState error={reference.error} retry={() => reference.refetch()} />}
    <section className="card records record-directory">
      <div className="directory-heading">
        <h2>{kanban ? 'Opportunity pipeline' : `All ${module}`}</h2>
        {!kanban && list.data?.meta && <span className="directory-count">{list.data.meta.total.toLocaleString('en-IN')} {list.data.meta.total === 1 ? labels[module].singular.toLowerCase() : module}</span>}
      </div>
      <FilterPanel>
        <SearchInput label={`Search ${module}`} value={search} setValue={updateFilter(setSearch)} />
        {!kanban && module !== 'contacts' && filter(module === 'leads' ? 'All statuses' : 'All stages', statuses, status, setStatus)}
        {module === 'leads' && filter('All sources', ref?.lead_sources, source, setSource)}
        {module === 'contacts' && <input aria-label="City" placeholder="Filter by city" value={city} onChange={event => updateFilter(setCity)(event.target.value)} />}
        {filter('All assignees', ref?.assignees, ownerId, setOwner)}
        <select aria-label="Sort records" value={order} onChange={event => updateFilter(setOrder)(event.target.value)}>
          <option value="created_at:desc">Newest first</option><option value="created_at:asc">Oldest first</option>
          <option value={module === 'opportunities' ? 'name:asc' : 'first_name:asc'}>Name A–Z</option>
          {module !== 'contacts' && <option value={module === 'leads' ? 'estimated_value:desc' : 'expected_revenue:desc'}>Highest value</option>}
        </select>
        {activeFilters && <button className="button directory-reset" type="button" onClick={resetFilters}><RotateCcw size={15} />Reset filters</button>}
      </FilterPanel>
      {kanban && ref && <KanbanBoard filters={filters} reference={ref} />}
      {!kanban && <>
        {list.isPending && <Skeleton />}
        {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
        {list.data && <>
          <DataTable label={labels[module].plural} items={list.data.data} keyFor={item => item.id}
            columns={recordColumns(module, ref)} onRowClick={item => open(module, item.id)} />
          <Pagination meta={list.data.meta} setPage={setPage} />
        </>}
      </>}
    </section>
    {create && ref && <RecordForm module={module} reference={ref} close={() => setCreate(false)} />}
  </>
}

function StageForm({ record, reference, close, initialStage }: {
  record: RecordItem; reference: Reference; close: () => void; initialStage?: number
}) {
  const [stage, setStage] = useState(initialStage ?? Number(record.opportunity_stage_id))
  const lost = reference.opportunity_stages.find(item => item.id === stage)?.slug === 'closed-lost'
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (reason: FormDataEntryValue | null) => send('patch', recordPath('opportunities', record.id) + '/stage', { opportunity_stage_id: stage, lost_reason: reason }),
    onSuccess: async result => { toast(result.message); close(); await invalidateCrm() },
  })
  return <Modal title="Change opportunity stage" close={close} busy={mutation.isPending}>
    <form className="modal-body stack" onSubmit={event => { event.preventDefault(); mutation.mutate(new FormData(event.currentTarget).get('lost_reason')) }}>
      <Field label="Stage"><select value={stage} onChange={e => setStage(Number(e.target.value))}>
        {reference.opportunity_stages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>
      {lost && <Field label="Lost reason"><textarea name="lost_reason" required maxLength={4000} defaultValue={String(record.lost_reason || '')} /></Field>}
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save stage'}</button></div>
    </form>
  </Modal>
}

function ConvertForm({ record, close }: { record: RecordItem; close: () => void }) {
  const [opportunity, setOpportunity] = useState(false)
  const toast = useToast()
  const { open } = useRecordNavigation()
  const mutation = useMutation({
    mutationFn: (name: FormDataEntryValue | null) => send<{ contact: RecordItem }>('post', recordPath('leads', record.id) + '/convert', {
      create_opportunity: opportunity, opportunity_name: name,
    }),
    onSuccess: async result => { toast(result.message); open('contacts', result.data.contact.id); await invalidateCrm() },
  })
  return <Modal title="Convert lead" close={close} busy={mutation.isPending}>
    <form className="modal-body stack" onSubmit={event => { event.preventDefault(); mutation.mutate(new FormData(event.currentTarget).get('opportunity_name')) }}>
      <p>Create a contact from {recordName(record)} and mark the lead as converted.</p>
      <label className="checkbox"><input type="checkbox" checked={opportunity} onChange={event => setOpportunity(event.target.checked)} />Also create an opportunity</label>
      {opportunity && <Field label="Opportunity name"><input name="opportunity_name" defaultValue={recordName(record) + ' opportunity'} required maxLength={255} /></Field>}
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Converting…' : 'Convert lead'}</button></div>
    </form>
  </Modal>
}

function RecordHistory({ module, id, reference }: { module: Module; id: number; reference?: Reference }) {
  const [kind, setKind] = useState<'notes' | 'activities'>('notes')
  const [page, setPage] = useState(1)
  const [note, setNote] = useState('')
  const toast = useToast()
  const list = useQuery({ queryKey: [module, id, kind, page], queryFn: () => get<History[]>(recordPath(module, id) + '/' + kind, { page }) })
  const mutation = useMutation({
    mutationFn: () => send('post', recordPath(module, id) + '/notes', { body: note }),
    onSuccess: async result => { toast(result.message); setNote(''); setPage(1); await invalidateCrm() },
  })
  return <section className="card detail-card">
    <div className="section-head"><h2>Record history</h2></div>
    <div className="segments">
      <button className="button" aria-pressed={kind === 'notes'} onClick={() => { setKind('notes'); setPage(1) }}>Notes</button>
      <button className="button" aria-pressed={kind === 'activities'} onClick={() => { setKind('activities'); setPage(1) }}>Activity</button>
    </div>
    {kind === 'notes' && <form className="stack" onSubmit={event => { event.preventDefault(); mutation.mutate() }}>
      <Field label="Add a note"><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={5000} required /></Field>
      <button className="button primary" disabled={mutation.isPending || !note.trim()}>{mutation.isPending ? 'Saving…' : 'Add note'}</button>
      {mutation.isError && <ErrorState error={mutation.error} />}
    </form>}
    {list.isPending && <Loading />}
    {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
    {list.data && (list.data.data.length ? <ul className="history">{list.data.data.map(item => <li key={item.id}>
      <p>{item.body || actionLabels[item.action || ''] || item.action}</p>
      <small>{item.author?.name} · {dateLabel(item.created_at, reference?.settings)}</small>
    </li>)}</ul> : <Empty label={kind === 'notes' ? 'No notes yet' : 'No activity yet'} />)}
    <Pagination meta={list.data?.meta} setPage={setPage} />
  </section>
}

function RelatedOpportunities({ id, reference }: { id: number; reference?: Reference }) {
  const [page, setPage] = useState(1)
  const list = useRecords('opportunities', { contact_id: id, page }, 'related')
  return <section className="card detail-card"><h2>Related opportunities</h2>
    {list.isPending && <Loading />}
    {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
    {list.data && <DataTable items={list.data.data} keyFor={item => item.id} label="Related opportunities" columns={[
      { name: 'Opportunity', render: item => <RecordLink module="opportunities" id={item.id}>{recordName(item)}</RecordLink> },
      { name: 'Stage', render: item => <StateBadge module="opportunities" record={item} reference={reference} /> },
    ]} />}
    <Pagination meta={list.data?.meta} setPage={setPage} />
  </section>
}

export function RecordDetail({ module, id, dismiss }: { module: Module; id: number; dismiss: () => void }) {
  const toast = useToast()
  const [modal, setModal] = useState<'edit' | 'delete' | 'convert' | 'stage'>()
  const close = () => setModal(undefined)
  const reference = useReference()
  const ref = reference.data
  const detail = useQuery({ queryKey: [module, 'detail', id], queryFn: () => get<RecordItem>(recordPath(module, id)), enabled: Number.isSafeInteger(id) && id > 0 })
  const remove = useMutation({
    mutationFn: () => send('delete', recordPath(module, id)),
    onSuccess: async result => { toast(result.message); dismiss(); await invalidateCrm() },
  })
  const record = detail.data?.data
  function show(spec: FieldSpec): ReactNode {
    if (!record) return null
    const value = record[spec.key]
    if (spec.key === 'assigned_user_id') return record.assignee?.name
    if (spec.related && value) return <RecordLink module={spec.related} id={Number(value)}>{labels[spec.related].singular} #{String(value)}</RecordLink>
    if (spec.key === stateKey(module) && module !== 'contacts') return <StateBadge module={module} record={record} reference={ref} />
    if (spec.options) return ref?.[spec.options].find(item => item.id === value)?.name
    if (spec.type === 'money') return currency(String(value || 0), ref?.settings)
    if (spec.type === 'date' && value) return dateLabel(String(value), ref?.settings)
    return value === null || value === undefined || value === '' ? '—' : String(value)
  }
  return <Modal title={record ? recordName(record) : `${labels[module].singular} details`} close={dismiss} className="record-dialog">
    <div className="modal-body record-dialog-body">
    {detail.isPending && <Skeleton />}
    {detail.isError && <ErrorState error={detail.error} retry={() => detail.refetch()} />}
    {reference.isError && <ErrorState error={reference.error} retry={() => reference.refetch()} />}
    {record && <>
      <div className="record-dialog-tools">
        {record.company_name && <p>{String(record.company_name)}</p>}
        <div className="actions">
        {module === 'leads' && !record.converted_at && <button className="button primary" onClick={() => setModal('convert')}><UserRoundCheck size={17} />Convert lead</button>}
        {module === 'opportunities' && <button className="button primary" disabled={!ref} onClick={() => setModal('stage')}>Change stage</button>}
        <button className="button" disabled={!ref} onClick={() => setModal('edit')}><Pencil size={16} />Edit</button>
        <button className="button danger-outline" onClick={() => { remove.reset(); setModal('delete') }}><Trash2 size={16} />Delete</button>
        </div>
      </div>
      <div className="detail-grid">
        <section className="card detail-card"><h2>{labels[module].singular} details</h2>
          <dl className="property-grid">{fields[module].map(spec => <div className={spec.type === 'textarea' ? 'wide' : ''} key={spec.key}>
            <dt>{spec.label}</dt><dd>{show(spec) || (record[spec.key] === 0 ? '0' : '—')}</dd>
          </div>)}
            <div><dt>Created by</dt><dd>{record.creator?.name || '—'}</dd></div>
            <div><dt>Created date</dt><dd>{dateLabel(record.created_at, ref?.settings)}</dd></div>
            <div><dt>Updated date</dt><dd>{dateLabel(record.updated_at, ref?.settings)}</dd></div>
          </dl>
        </section>
        <RecordHistory key={id} module={module} id={id} reference={ref} />
      </div>
      {module === 'contacts' && <RelatedOpportunities id={id} reference={ref} />}
      {modal === 'edit' && ref && <RecordForm module={module} reference={ref} record={record} close={close} />}
      {modal === 'stage' && ref && <StageForm record={record} reference={ref} close={close} />}
      {modal === 'convert' && <ConvertForm record={record} close={close} />}
      {modal === 'delete' && <Confirm title={`Delete ${labels[module].singular.toLowerCase()}?`} text={`Delete ${recordName(record)} from your CRM records?`}
        confirmLabel="Delete record" busy={remove.isPending} error={remove.error} close={close} confirm={() => remove.mutate()} destructive />}
    </>}
  </div>
  </Modal>
}
