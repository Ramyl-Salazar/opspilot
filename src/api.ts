import { offlineRequests } from './data'
import type { ActivityEvent, CreateRequestInput, Evaluation, OpsRequest, RequestStatus, RoutingRule } from './types'

const TOKEN_KEY = 'opspilot-demo-token'
let tokenPromise: Promise<string> | null = null

async function ensureToken(): Promise<string> {
  const existing = window.sessionStorage.getItem(TOKEN_KEY)
  if (existing) return existing
  if (!tokenPromise) {
    tokenPromise = fetch('/api/auth/demo', { method: 'POST' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not start demo session')
        const payload = await response.json() as { token: string }
        window.sessionStorage.setItem(TOKEN_KEY, payload.token)
        return payload.token
      })
      .finally(() => { tokenPromise = null })
  }
  return tokenPromise
}

async function authorizedFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = await ensureToken()
  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (options.body) headers.set('Content-Type', 'application/json')
  let response = await fetch(path, { ...options, headers })
  if (response.status === 401) {
    // Another request may have refreshed this session while this response was in flight.
    if (window.sessionStorage.getItem(TOKEN_KEY) === token) {
      window.sessionStorage.removeItem(TOKEN_KEY)
    }
    const refreshed = await ensureToken()
    headers.set('Authorization', `Bearer ${refreshed}`)
    response = await fetch(path, { ...options, headers })
  }
  return response
}

async function failure(response: Response, fallback: string): Promise<Error> {
  try {
    const payload = await response.json() as { detail?: unknown }
    if (typeof payload.detail === 'string') return new Error(payload.detail)
  } catch {
    // Not JSON (a platform error page, say): the fallback message is more useful.
  }
  return new Error(fallback)
}

export async function getRequests(): Promise<{ items: OpsRequest[]; offline: boolean }> {
  try {
    const response = await authorizedFetch('/api/requests')
    if (!response.ok) throw new Error('API unavailable')
    return { items: await response.json() as OpsRequest[], offline: false }
  } catch {
    return { items: offlineRequests(), offline: true }
  }
}

export async function createRequest(input: CreateRequestInput): Promise<OpsRequest> {
  const response = await authorizedFetch('/api/requests', { method: 'POST', body: JSON.stringify(input) })
  if (!response.ok) throw await failure(response, 'The request could not be created. Check the API and try again.')
  return await response.json() as OpsRequest
}

export async function reviewRequest(id: string, status: RequestStatus): Promise<OpsRequest> {
  const response = await authorizedFetch(`/api/requests/${id}/review`, { method: 'POST', body: JSON.stringify({ status }) })
  if (!response.ok) throw await failure(response, 'The review could not be saved.')
  return await response.json() as OpsRequest
}

export async function correctRequest(id: string, category: string): Promise<OpsRequest> {
  const response = await authorizedFetch(`/api/requests/${id}/correct`, { method: 'POST', body: JSON.stringify({ category }) })
  if (!response.ok) throw await failure(response, 'The correction could not be saved.')
  return await response.json() as OpsRequest
}

export async function getActivity(): Promise<ActivityEvent[]> {
  try {
    const response = await authorizedFetch('/api/activity')
    if (!response.ok) throw new Error('Activity unavailable')
    return await response.json() as ActivityEvent[]
  } catch {
    return []
  }
}

async function getPublic<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path)
    return response.ok ? await response.json() as T : null
  } catch {
    return null
  }
}

export const getRules = () => getPublic<RoutingRule[]>('/api/rules')
export const getEvaluation = () => getPublic<Evaluation>('/api/evaluation')

export function forgetSession() {
  window.sessionStorage.removeItem(TOKEN_KEY)
}
