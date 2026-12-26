import { PipelineSettings } from './PipelineSettings'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Database, Plus, Settings2, ShieldCheck, Sparkles, Trash2, UsersRound } from 'lucide-react'
import { get, invalidateCrm, permitted, send, type Option, type Role, type Settings, type User } from './api'
import { Badge, Confirm, DataTable, ErrorState, Field, FilterPanel, Modal, PageTitle, Pagination, SearchInput, Skeleton, useToast } from './ui'

function UserForm({ user, roles, managers, close }: { user?: User; roles: Role[]; managers: Option[]; close: () => void }) {
  const toast = useToast()
  const [roleId, setRoleId] = useState(user?.roles[0]?.id || roles[0]?.id)
  const isRep = roles.some(role => role.id === roleId && role.slug === 'sales-rep')
  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => send(user ? 'patch' : 'post', user ? `/users/${user.id}` : '/users', body),
    onSuccess: async response => { toast(response.message); close(); await invalidateCrm() },
  })
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    mutation.mutate({ ...Object.fromEntries(form), active: form.has('active'), manager_id: form.get('manager_id') || null })
  }
  return <Modal title={user ? 'Edit user' : 'Create user'} close={close} busy={mutation.isPending}>
    <form className="modal-body" onSubmit={save}>
      <div className="form-grid">
        <Field label="Full name"><input name="name" defaultValue={user?.name} maxLength={255} required /></Field>
        <Field label="Email"><input name="email" type="email" defaultValue={user?.email} maxLength={254} required /></Field>
        <Field label="Role"><select name="role_id" value={roleId} onChange={event => setRoleId(Number(event.target.value))}>
          {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select></Field>
        {isRep && <Field label="Reporting manager"><select name="manager_id" defaultValue={user?.manager_id || ''}>
          <option value="">None</option>
          {user?.manager_id && !managers.some(manager => manager.id === user.manager_id) && <option value={user.manager_id}>Current manager</option>}
          {managers.map(manager => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
        </select></Field>}
        {!user && <>
          <Field label="Password"><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></Field>
          <Field label="Confirm password"><input name="password_confirmation" type="password" autoComplete="new-password" required /></Field>
        </>}
        <label className="checkbox"><input name="active" type="checkbox" defaultChecked={user?.active ?? true} />Active account</label>
      </div>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button" type="button" disabled={mutation.isPending} onClick={close}>Cancel</button>
        <button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save user'}</button></div>
    </form>
  </Modal>
}

function ResetForm({ user, close }: { user: User; close: () => void }) {
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (body: Record<string, FormDataEntryValue>) => send('post', `/users/${user.id}/reset-password`, body),
    onSuccess: result => { toast(result.message); close() },
  })
  return <Modal title={`Reset password for ${user.name}`} close={close} busy={mutation.isPending}>
    <form className="modal-body stack" onSubmit={e => { e.preventDefault(); mutation.mutate(Object.fromEntries(new FormData(e.currentTarget))) }}>
      <p>Set a new password of at least 12 characters. Existing sessions will be signed out.</p>
      <Field label="New password"><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></Field>
      <Field label="Confirm password"><input name="password_confirmation" type="password" autoComplete="new-password" required /></Field>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Resetting…' : 'Reset password'}</button></div>
    </form>
  </Modal>
}

function UserManagement({ actor }: { actor: User }) {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [active, setActive] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState<User | 'new'>()
  const [reset, setReset] = useState<User>()
  const allRoles = useQuery({ queryKey: ['roles'], queryFn: () => get<Role[]>('/roles') })
  const roles = (allRoles.data?.data || []).filter(item => actor.roles.some(role => role.slug === 'super-admin') || ['sales-rep', 'sales-manager'].includes(item.slug || ''))
  const managers = useQuery({ queryKey: ['managers'], queryFn: () => get<Option[]>('/users/managers') })
  const users = useQuery({ queryKey: ['users', search, role, active, page], queryFn: () => get<User[]>('/users', {
    search, role_id: role || undefined, active: active || undefined, page,
  }) })
  return <section className="card records">
    <div className="section-head padded"><h2>User management</h2><button disabled={!allRoles.data || !managers.data} className="button primary" onClick={() => setForm('new')}><Plus size={17} />Create user</button></div>
    <FilterPanel>
      <SearchInput label="Search users" value={search} setValue={value => { setSearch(value); setPage(1) }} />
      <select aria-label="Filter by role" value={role} onChange={e => { setRole(e.target.value); setPage(1) }}>
        <option value="">All roles</option>{roles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select aria-label="Filter by account status" value={active} onChange={e => { setActive(e.target.value); setPage(1) }}>
        <option value="">All accounts</option><option value="1">Active</option><option value="0">Inactive</option>
      </select>
    </FilterPanel>
    {users.isPending && <Skeleton />}
    {[users, allRoles, managers].filter(query => query.isError).map((query, index) => <ErrorState key={index} error={query.error} retry={() => query.refetch()} />)}
    {users.data && <DataTable items={users.data.data} keyFor={item => item.id} label="Users" columns={[
      { name: 'Name', render: item => <div className="table-person"><strong>{item.name}</strong><small>{item.email}</small></div> },
      { name: 'Role', render: item => item.roles.map(role => role.name).join(', ') },
      { name: 'Manager', render: item => managers.data?.data.find(manager => manager.id === item.manager_id)?.name || (item.manager_id ? 'Assigned' : '—') },
      { name: 'Status', render: item => <Badge label={item.active ? 'Active' : 'Inactive'} slug={item.active ? 'closed-won' : 'closed-lost'} /> },
      { name: 'Actions', render: item => <div className="actions">
        <button className="button small" disabled={!allRoles.data || !managers.data} onClick={() => setForm(item)}>Edit</button>
        <button className="button small" onClick={() => setReset(item)}>Reset password</button>
      </div> },
    ]} />}
    <Pagination meta={users.data?.meta} setPage={setPage} />
    {form && managers.data && <UserForm user={form === 'new' ? undefined : form} roles={roles} managers={managers.data.data} close={() => setForm(undefined)} />}
    {reset && <ResetForm user={reset} close={() => setReset(undefined)} />}
  </section>
}

function RoleForm({ role, permissions, close }: { role?: Role; permissions: Option[]; close: () => void }) {
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (data: { name: string; permission_ids: number[] }) =>
      send(role ? 'patch' : 'post', role ? `/roles/${role.id}` : '/roles', data),
    onSuccess: async response => { toast(response.message); close(); await invalidateCrm() },
  })
  return <Modal title={role ? 'Edit role' : 'Create role'} close={close} busy={mutation.isPending}>
    <form className="modal-body stack" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      mutation.mutate({ name: String(fields.get('name')), permission_ids: fields.getAll('permissions').map(Number) })
    }}>
      <Field label="Role name"><input name="name" required maxLength={100} defaultValue={role?.name} /></Field>
      <fieldset className="role-grants"><legend>Permissions</legend>
        {permissions.filter(permission => permission.slug !== 'data.manage').map(permission => <label key={permission.id} className="checkbox">
          <input type="checkbox" name="permissions" value={permission.id} defaultChecked={role?.permissions?.some(item => item.id === permission.id)} />
          {permission.name}
        </label>)}
      </fieldset>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save role'}</button></div>
    </form>
  </Modal>
}

function RolesPermissions({ actor }: { actor: User }) {
  const [form, setForm] = useState<Role | 'new'>()
  const [removal, setRemoval] = useState<Role>()
  const toast = useToast()
  const superAdmin = actor.roles.some(role => role.slug === 'super-admin')
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => get<Role[]>('/roles') })
  const permissions = useQuery({ queryKey: ['permissions'], queryFn: () => get<Option[]>('/permissions'), enabled: superAdmin })
  const remove = useMutation({
    mutationFn: (id: number) => send('delete', `/roles/${id}`),
    onSuccess: async response => { toast(response.message); setRemoval(undefined); await invalidateCrm() },
  })
  return <section className="card detail-card"><div className="section-head"><h2>Roles and permissions</h2>
    {superAdmin && <button className="button primary" onClick={() => setForm('new')} disabled={!permissions.data}><Plus size={17} />Create role</button>}
    </div>
    {roles.isPending && <Skeleton />}
    {roles.isError && <ErrorState error={roles.error} retry={() => roles.refetch()} />}
    {permissions.isError && <ErrorState error={permissions.error} retry={() => permissions.refetch()} />}
    <div className="role-grid">{roles.data?.data.map(role => <div className="role-card" key={role.id}>
      <h3><ShieldCheck size={19} />{role.name}</h3>
      {role.permissions?.length ? <ul>{role.permissions.map(permission => <li key={permission.id}>{permission.name}</li>)}</ul> : <p>No permissions assigned.</p>}
      {superAdmin && role.slug?.startsWith('custom-') && <div className="actions role-actions">
        <button className="button small" onClick={() => setForm(role)} disabled={!permissions.data}>Edit role</button>
        <button className="button small danger-outline" onClick={() => { remove.reset(); setRemoval(role) }}>Delete role</button>
      </div>}
    </div>)}</div>
    {form && permissions.data && <RoleForm role={form === 'new' ? undefined : form} permissions={permissions.data.data} close={() => setForm(undefined)} />}
    {removal && <Confirm title="Delete role?" text={`Delete the ${removal.name} role?`} confirmLabel="Delete role"
      busy={remove.isPending} error={remove.error} close={() => setRemoval(undefined)} confirm={() => remove.mutate(removal.id)} destructive />}
  </section>
}

const currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY']
const dateFormats = ['dd MMM yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']
function GeneralSettings() {
  const toast = useToast()
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => get<Settings>('/settings') })
  const mutation = useMutation({
    mutationFn: (body: Record<string, FormDataEntryValue>) => send('patch', '/settings', body),
    onSuccess: async result => { toast(result.message); await invalidateCrm() },
  })
  const current = settings.data?.data
  return <section className="card detail-card"><h2>General settings</h2>
    {settings.isPending && <Skeleton />}
    {settings.isError && <ErrorState error={settings.error} retry={() => settings.refetch()} />}
    {current && <form className="stack" onSubmit={event => {
      event.preventDefault(); mutation.mutate(Object.fromEntries(new FormData(event.currentTarget)))
    }}>
      <div className="form-grid">
        <Field label="Application name"><input name="app_name" defaultValue={current.app_name} required maxLength={80} /></Field>
        <Field label="Company name"><input name="company_name" defaultValue={current.company_name} required maxLength={120} /></Field>
        <Field label="Company logo URL" wide><input name="company_logo" type="url" defaultValue={current.company_logo || ''} placeholder="https://example.com/logo.png" maxLength={2048} /></Field>
        <Field label="Default currency"><select name="currency" defaultValue={current.currency}>{currencies.map(code => <option key={code}>{code}</option>)}</select></Field>
        <Field label="Timezone"><input name="timezone" defaultValue={current.timezone} required placeholder="Asia/Kolkata" /></Field>
        <Field label="Date format"><select name="date_format" defaultValue={current.date_format}>{dateFormats.map(format => <option key={format}>{format}</option>)}</select></Field>
      </div>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save settings'}</button></div>
    </form>}
  </section>
}

function DataManagement() {
  const [action, setAction] = useState<'clear' | 'generate'>()
  const [result, setResult] = useState('')
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (operation: 'clear' | 'generate') => send('post', '/settings/data/' + operation,
      operation === 'clear' ? { confirmation: 'CLEAR' } : {}),
    onSuccess: async response => {
      setResult(response.message); toast(response.message); setAction(undefined); await invalidateCrm()
    },
  })
  const choose = (operation: 'clear' | 'generate') => { mutation.reset(); setAction(operation) }
  return <section className="card detail-card"><h2>Data management</h2>
    <div className="maintenance-item"><div><h3>Generate sample data</h3><p>Add 100 leads, 50 contacts, and 30 opportunities with related notes and activities.</p></div>
      <button className="button primary" onClick={() => choose('generate')}><Sparkles size={17} />Generate sample data</button></div>
    <div className="maintenance-item danger-zone"><div><h3>Clear CRM data</h3><p>Permanently delete all leads, contacts, opportunities, notes, and CRM activity.</p></div>
      <button className="button danger-outline" onClick={() => choose('clear')}><Trash2 size={17} />Clear CRM data</button></div>
    {result && <p className="operation-result" role="status">{result}</p>}
    {action && <Confirm title={action === 'clear' ? 'Permanently clear CRM data?' : 'Generate sample data?'}
      text={action === 'clear'
        ? 'This permanently deletes all CRM records, notes, and activity. This action cannot be undone. Users, roles, settings, and administrative audit logs will be preserved.'
        : 'Create a linked set of sample leads, contacts, and opportunities assigned to existing active users.'}
      typeWord={action === 'clear' ? 'CLEAR' : undefined} destructive={action === 'clear'}
      confirmLabel={action === 'clear' ? 'Clear CRM data' : 'Generate sample data'} busy={mutation.isPending} error={mutation.error}
      close={() => setAction(undefined)} confirm={() => mutation.mutate(action)} />}
  </section>
}

const sections = [
  { key: 'users', label: 'User management', permission: 'users.manage', icon: UsersRound },
  { key: 'roles', label: 'Roles and permissions', permission: 'roles.view', icon: ShieldCheck },
  { key: 'pipeline', label: 'Opportunity stages', permission: 'pipeline.manage', icon: Settings2 },
  { key: 'general', label: 'General settings', permission: 'settings.manage', icon: Settings2 },
  { key: 'data', label: 'Data management', permission: 'data.manage', icon: Database },
] as const

export function SettingsPage({ user }: { user: User }) {
  const available = sections.filter(section => permitted(user, section.permission))
  const [current, setCurrent] = useState(available[0]?.key)
  return <>
    <PageTitle title="Settings" description="Manage CRM users, permissions, and workspace preferences." />
    <nav className="settings-tabs" aria-label="Settings sections">{available.map(section =>
      <button className="button" key={section.key} aria-pressed={current === section.key} onClick={() => setCurrent(section.key)}>
        <section.icon size={18} />{section.label}
      </button>)}</nav>
    {current === 'users' && <UserManagement actor={user} />}
    {current === 'roles' && <RolesPermissions actor={user} />}
    {current === 'pipeline' && <PipelineSettings />}
    {current === 'general' && <GeneralSettings />}
    {current === 'data' && <DataManagement />}
  </>
}
