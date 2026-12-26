import axios from 'axios'
import { QueryClient, useQuery } from '@tanstack/react-query'

export type PageMeta = { current_page: number; last_page: number; per_page: number; total: number }
export type Envelope<T> = { success: boolean; message: string; data: T; meta?: PageMeta; errors?: Record<string, string[]> }
export type Option = { id: number; name: string; slug?: string }
export type OpportunityStage = Option & { slug: string; position: number; description: string | null }
export type Role = Option & { permissions?: Option[] }
export type User = Option & { email: string; active: boolean; manager_id: number | null; roles: Role[]; permissions?: string[] }
export type Settings = {
  app_name: string; company_name: string; company_logo: string | null;
  currency: string; timezone: string; date_format: string
}
export type Reference = {
  lead_statuses: Option[]; lead_sources: Option[]; opportunity_stages: OpportunityStage[]; assignees: Option[]; settings: Settings
}
export type RecordItem = {
  id: number; assignee?: Option; creator?: Option; created_at: string; updated_at: string; converted_at?: string | null;
  [key: string]: string | number | Option | null | undefined
}
export type History = { id: number; body?: string; action?: string; author?: Option; created_at: string; record_type?: string; record_id?: number }
export const modules = ['leads', 'contacts', 'opportunities'] as const
export type Module = typeof modules[number]

const origin = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')
const transport = axios.create({
  baseURL: origin, withCredentials: true, withXSRFToken: true, timeout: 15000,
  headers: { Accept: 'application/json' },
})

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: (failure, error) => ![401, 403, 404, 419, 422].includes(status(error) ?? 0) && failure < 1,
    },
  },
})

transport.interceptors.response.use(undefined, error => {
  const code = status(error)
  const url = error.config?.url
  if ((code === 401 || code === 419) && url !== '/api/v1/auth/profile' && url !== '/api/v1/auth/login'
    && queryClient.getQueryData(['session'])) {
    queryClient.removeQueries({ predicate: query => query.queryKey[0] !== 'session' })
    queryClient.setQueryData(['session'], null)
    window.dispatchEvent(new Event('crm-session-expired'))
  }
  return Promise.reject(error)
})

export function status(error: unknown) {
  return axios.isAxiosError(error) ? error.response?.status : undefined
}

export function errorText(error: unknown) {
  if (axios.isAxiosError<Envelope<unknown>>(error)) {
    const response = error.response?.data
    if (response?.errors) return Object.values(response.errors).flat().join(' ')
    return response?.message || 'Unable to reach the CRM API. Try again.'
  }
  return error instanceof Error ? error.message : 'The request failed.'
}

export async function get<T>(path: string, params?: Record<string, unknown>) {
  return (await transport.get<Envelope<T>>('/api/v1' + path, { params })).data
}

export async function send<T = unknown>(method: 'post' | 'patch' | 'delete', path: string, body?: unknown) {
  return (await transport.request<Envelope<T>>({ method, url: '/api/v1' + path, data: body })).data
}

export async function signIn(email: string, password: string) {
  await transport.get('/sanctum/csrf-cookie')
  const response = await send<User>('post', '/auth/login', { email, password })
  queryClient.removeQueries({ predicate: query => query.queryKey[0] !== 'session' })
  queryClient.setQueryData(['session'], response.data)
}

export function invalidateCrm() {
  return queryClient.invalidateQueries({ predicate: query => query.queryKey[0] !== 'session' })
}

export function permitted(user: User, permission: string) {
  return user.roles.some(role => role.slug === 'super-admin') || Boolean(user.permissions?.includes(permission))
}

export function recordName(record: RecordItem) {
  return String(record.name ?? [record.first_name, record.last_name].filter(Boolean).join(' '))
}

export function currency(value: number | string | null | undefined, settings?: Settings) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: settings?.currency || 'INR', maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

export function dateLabel(value: string, settings?: Settings) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = new Date(dateOnly ? value + 'T00:00:00Z' : value)
  if (isNaN(date.valueOf())) return value
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: settings?.date_format === 'dd MMM yyyy' || !settings ? 'short' : '2-digit',
    year: 'numeric', timeZone: dateOnly ? 'UTC' : settings?.timezone || 'Asia/Kolkata',
  }).formatToParts(date)
  const part = (type: string) => parts.find(item => item.type === type)?.value
  const [day, month, year] = [part('day'), part('month'), part('year')]
  switch (settings?.date_format) {
    case 'dd/MM/yyyy': return [day, month, year].join('/')
    case 'MM/dd/yyyy': return [month, day, year].join('/')
    case 'yyyy-MM-dd': return [year, month, day].join('-')
    default: return [day, month, year].join(' ')
  }
}

export const actionLabels: Record<string, string> = {
  created: 'Created record', updated: 'Updated record', stage_updated: 'Changed opportunity stage',
  converted: 'Converted lead', deleted: 'Deleted record', note_added: 'Added a note',
}

export function useReference(enabled = true) {
  return useQuery({ queryKey: ['reference'], queryFn: async () => (await get<Reference>('/reference')).data, enabled })
}
