import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowUpRight, ChevronDown, ChevronRight, CircleUserRound, ContactRound, KeyRound, LayoutDashboard, LogOut, Menu, PanelLeftClose, Settings as SettingsIcon, Target, TrendingUp, UsersRound } from 'lucide-react'
import { get, modules, permitted, queryClient, send, signIn, status, useReference, type User } from './api'
import { ErrorState, Field, Loading, Modal, useToast } from './ui'
import { Dashboard } from './Dashboard'
import { Records, RecordDetail } from './Records'
import { useRecordNavigation } from './recordNavigation'
import { SettingsPage } from './Settings'

const nav = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/leads', label: 'Leads', icon: UsersRound },
  { path: '/contacts', label: 'Contacts', icon: ContactRound },
  { path: '/opportunities', label: 'Opportunities', icon: Target },
  { path: '/settings', label: 'Settings', icon: SettingsIcon },
]

function Brand({ name = 'Rasi CRM', logo }: { name?: string; logo?: string | null }) {
  return <div className="brand">{logo ? <img className="brand-icon" src={logo} alt="" referrerPolicy="no-referrer" /> :
    <span className="brand-icon"><TrendingUp size={21} /></span>}<strong>{name}</strong></div>
}

function Login({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const login = useMutation({ mutationFn: () => signIn(email, password) })
  return <main className="login-shell">
    <div className="login-decoration" aria-hidden="true"><div /><div /><div /></div>
    <section className="login-card card">
      <Brand />
      <h1>Sign in</h1>
      <p>Access your sales workspace.</p>
      {expired && <p className="error" role="status">Your session expired. Sign in to continue.</p>}
      <form onSubmit={e => { e.preventDefault(); login.mutate() }} className="stack">
        <Field label="Email address"><input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {login.isError && <ErrorState error={login.error} />}
        <button className="button primary" disabled={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in'}<ArrowUpRight size={16} /></button>
      </form>
    </section>
  </main>
}

function PasswordDialog({ close }: { close: () => void }) {
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (body: Record<string, FormDataEntryValue>) => send('patch', '/auth/password', body),
    onSuccess: result => { toast(result.message); close() },
  })
  function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }
  return <Modal title="Change password" close={close} busy={mutation.isPending}>
    <form className="modal-body stack" onSubmit={change}>
      <Field label="Current password"><input type="password" name="current_password" required autoComplete="current-password" /></Field>
      <Field label="New password"><input type="password" name="password" required minLength={12} maxLength={72} autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><input type="password" name="password_confirmation" required autoComplete="new-password" /></Field>
      {mutation.isError && <ErrorState error={mutation.error} />}
      <div className="modal-actions"><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Change password'}</button></div>
    </form>
  </Modal>
}

function Navigation({ showSettings, showCrm, close }: { showSettings: boolean; showCrm: boolean; close?: () => void }) {
  return <nav aria-label="Main navigation" className="nav-list">{nav.filter(item => item.path === '/settings' ? showSettings : showCrm).map(item =>
    <NavLink key={item.path} to={item.path} end={item.path === '/'} onClick={close} title={item.label}>
      <item.icon size={19} /><span>{item.label}</span>
    </NavLink>)}</nav>
}

function Layout({ user, showSettings }: { user: User; showSettings: boolean }) {
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [password, setPassword] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)
  const location = useLocation()
  const showCrm = permitted(user, 'crm.use')
  const reference = useReference(showCrm)
  const settings = reference.data?.settings
  const logout = useMutation({ mutationFn: () => send('post', '/auth/logout'), onSuccess: () => {
    queryClient.removeQueries({ predicate: query => query.queryKey[0] !== 'session' })
    queryClient.setQueryData(['session'], null)
  } })
  const section = nav.find(item => item.path !== '/' && location.pathname.startsWith(item.path))
  const recordDialog = useRecordNavigation()
  const record = recordDialog.selected

  useEffect(() => { document.title = settings?.app_name || 'Rasi CRM' }, [settings?.app_name])

  return <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
    <a href="#workspace" className="skip-link">Skip to content</a>
    <aside className="sidebar"><Brand name={settings?.app_name} logo={settings?.company_logo} />
      <Navigation showSettings={showSettings} showCrm={showCrm} />
      <div className="sidebar-footer">{settings?.company_name || 'Rasi'}</div>
    </aside>
    <header className="topbar">
      <div className="topbar-left">
        <button className="button icon-only desktop-menu" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <PanelLeftClose size={20} />
        </button>
        <button className="button icon-only mobile-menu" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={21} /></button>
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          {section ? <><Link to="/">Dashboard</Link><ChevronRight size={13} />
            <span aria-current="page">{section.label}</span>
          </> : <span aria-current="page">Dashboard</span>}
        </nav>
      </div>
      <details className="profile" ref={menu}>
        <summary aria-label="User profile"><span className="avatar">{user.name.split(' ').slice(0, 2).map(part => part[0]).join('')}</span>
          <span className="profile-name"><strong>{user.name}</strong><small>{user.roles.map(role => role.name).join(', ')}</small></span><ChevronDown size={15} /></summary>
        <div className="profile-menu card">
          <div className="profile-email"><CircleUserRound size={17} />{user.email}</div>
          <button type="button" onClick={() => { if (menu.current) menu.current.open = false; setPassword(true) }}><KeyRound size={16} />Change password</button>
          <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()}><LogOut size={16} />{logout.isPending ? 'Signing out…' : 'Sign out'}</button>
          {logout.isError && <ErrorState error={logout.error} />}
        </div>
      </details>
    </header>
    <main id="workspace" className="workspace" tabIndex={-1}><Outlet /></main>
    {showCrm && record && <RecordDetail key={record.module + ':' + record.id} {...record} dismiss={recordDialog.close} />}
    {drawer && <Modal drawer title="Navigation" close={() => setDrawer(false)}><div className="drawer"><Navigation showSettings={showSettings} showCrm={showCrm} close={() => setDrawer(false)} /></div></Modal>}
    {password && <PasswordDialog close={() => setPassword(false)} />}
  </div>
}

function PermissionGuard({ allowed, children }: { allowed: boolean; children: React.ReactNode }) {
  return allowed ? children : <ErrorState error={new Error('You do not have permission to view this page.')} />
}

export function App() {
  const [expired, setExpired] = useState(false)
  const session = useQuery({
    queryKey: ['session'], staleTime: Infinity,
    queryFn: async () => { try { return (await get<User>('/auth/profile')).data } catch (error) { if (status(error) === 401) return null; throw error } },
  })
  useEffect(() => {
    const listener = () => setExpired(true)
    window.addEventListener('crm-session-expired', listener)
    return () => window.removeEventListener('crm-session-expired', listener)
  }, [])
  useEffect(() => { if (session.data) setExpired(false) }, [session.data])
  if (session.isPending) return <Loading label="Opening workspace…" />
  if (session.isError) return <div className="login-shell"><ErrorState error={session.error} retry={() => session.refetch()} /></div>
  if (!session.data) return <Login expired={expired} />
  const user = session.data
  const crm = permitted(user, 'crm.use')
  const showSettings = ['users.manage', 'roles.view', 'settings.manage', 'data.manage', 'pipeline.manage'].some(permission => permitted(user, permission))
  return <Routes>
    <Route element={<Layout user={user} showSettings={showSettings} />}>
      <Route index element={showSettings && !crm ? <Navigate to="/settings" replace /> : <PermissionGuard allowed={crm}><Dashboard /></PermissionGuard>} />
      {modules.map(module => <Route key={module} path={module + '/:id?'}
        element={<PermissionGuard allowed={crm}><Records key={module} module={module} /></PermissionGuard>} />)}
      <Route path="settings" element={<PermissionGuard allowed={showSettings}><SettingsPage user={user} /></PermissionGuard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
}
