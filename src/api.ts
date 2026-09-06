import { seedRequests } from './data'
import type { ActivityEvent, CreateRequestInput, OpsRequest, RequestStatus } from './types'

const TOKEN_KEY = 'opspilot-demo-token'
const wait = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))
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
    window.sessionStorage.removeItem(TOKEN_KEY)
    const refreshed = await ensureToken()
    headers.set('Authorization', `Bearer ${refreshed}`)
    response = await fetch(path, { ...options, headers })
  }
  return response
}

export async function getRequests(): Promise<{ items: OpsRequest[]; offline: boolean }> {
  try {
    const response = await authorizedFetch('/api/requests')
    if (!response.ok) throw new Error('API unavailable')
    return { items: await response.json() as OpsRequest[], offline: false }
  } catch {
    await wait(260)
    return { items: seedRequests, offline: true }
  }
}

export async function createRequest(input: CreateRequestInput): Promise<OpsRequest> {
  const response = await authorizedFetch('/api/requests', { method: 'POST', body: JSON.stringify(input) })
  if (!response.ok) throw new Error('The request could not be created. Check the API and try again.')
  return await response.json() as OpsRequest
}

export async function reviewRequest(id: string, status: RequestStatus): Promise<OpsRequest> {
  const response = await authorizedFetch(`/api/requests/${id}/review`, { method: 'POST', body: JSON.stringify({ status }) })
  if (!response.ok) throw new Error('The review could not be saved.')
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
