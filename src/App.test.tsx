import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'
import { offlineRequests } from './data'
import type { OpsRequest } from './types'

const rules = [{ category: 'Finance', owner: 'Finance committee', signals: ['invoice'] }, { category: 'Events', owner: 'Programs team', signals: ['event'] }]

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function mockApi(overrides: (path: string, init?: RequestInit) => Response | null = () => null) {
  const requests: OpsRequest[] = offlineRequests()
  const calls: Array<[string, RequestInit | undefined]> = []
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    calls.push([path, init])
    const override = overrides(path, init)
    if (override) return override
    if (path === '/api/auth/demo') return json({ token: 'token' })
    if (path === '/api/requests' && init?.method === 'POST') return json({ ...requests[0], ...JSON.parse(init.body as string), id: 'REQ-1051', status: 'Needs review', category: 'General' }, 201)
    if (path === '/api/requests') return json(requests)
    if (path === '/api/activity') return json([])
    if (path === '/api/rules') return json(rules)
    if (path === '/api/evaluation') return json(null, 404)
    const review = path.match(/\/api\/requests\/(.+)\/review/)
    if (review) return json({ ...requests.find((request) => request.id === review[1]), ...JSON.parse(init?.body as string) })
    const correct = path.match(/\/api\/requests\/(.+)\/correct/)
    if (correct) return json({ ...requests.find((request) => request.id === correct[1]), category: 'Events', suggestedOwner: 'Programs team', corrected: true })
    return json({}, 404)
  }))
  return calls
}

beforeEach(() => {
  window.sessionStorage.clear()
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('moves a request through approval with the matching status', async () => {
    const calls = mockApi()
    render(<App />)
    const approve = await screen.findByRole('button', { name: 'Approve & route' })
    fireEvent.click(approve)
    expect(await screen.findByText('Approved and queued for routing.')).toBeInTheDocument()
    expect(calls.find(([path]) => path.endsWith('/REQ-1050/review'))?.[1]?.body).toBe(JSON.stringify({ status: 'Ready to route' }))
    expect(screen.getByRole('button', { name: 'Start work' })).toBeInTheDocument()
  })

  it('saves a correction and shows the new route', async () => {
    const calls = mockApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Correct route' }))
    fireEvent.change(screen.getByLabelText('Correct category'), { target: { value: 'Events' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save correction' }))
    expect(await screen.findByText('Corrected to Events. Now routed to Programs team.')).toBeInTheDocument()
    expect(calls.find(([path]) => path.endsWith('/correct'))?.[1]?.body).toBe(JSON.stringify({ category: 'Events' }))
  })

  it('surfaces the server message when a change is refused', async () => {
    mockApi((path) => path.endsWith('/review') ? json({ detail: 'A request cannot move from Needs review to Resolved.' }, 409) : null)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & route' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot move')
  })

  it('creates a request from a sample with the N shortcut', async () => {
    const calls = mockApi()
    render(<App />)
    await screen.findByRole('button', { name: 'Approve & route' })
    fireEvent.keyDown(document.body, { key: 'n' })
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Urgent access issue' }))
    fireEvent.click(within(dialog).getByRole('button', { name: /Create & classify/ }))
    expect(await screen.findByText(/REQ-1051 was classified as General/)).toBeInTheDocument()
    const body = JSON.parse(calls.find(([path, init]) => path === '/api/requests' && init?.method === 'POST')?.[1]?.body as string)
    expect(body.title).toBe('Locked out of the member portal')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('does not hijack browser shortcuts', async () => {
    mockApi()
    render(<App />)
    await screen.findByRole('button', { name: 'Approve & route' })
    fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('filters and searches the queue', async () => {
    mockApi()
    render(<App />)
    await screen.findByRole('button', { name: 'Approve & route' })
    fireEvent.click(screen.getByRole('button', { name: 'Resolved', pressed: false }))
    expect(screen.queryByText('Member portal access issue')).not.toBeInTheDocument()
    expect(screen.getByText('Volunteer shift change')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search requests'), { target: { value: 'no such thing' } })
    expect(screen.getByText('No matching requests')).toBeInTheDocument()
  })

  it('falls back to a read-only sample when the API is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down') }))
    render(<App />)
    expect(await screen.findByText(/read-only sample/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve & route' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /New request/ })).toBeDisabled()
  })

  it('keeps a newer retry result when an earlier retry finishes later', async () => {
    let finishSlowRetry!: (response: Response) => void
    const slowRetry = new Promise<Response>((resolve) => { finishSlowRetry = resolve })
    let requestCalls = 0
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/auth/demo') return json({ token: 'token' })
      if (path === '/api/requests') {
        requestCalls += 1
        if (requestCalls === 1) throw new Error('network down')
        if (requestCalls === 2) return slowRetry
        return json(offlineRequests())
      }
      if (path === '/api/activity' || path === '/api/rules') return json([])
      return json(null, 404)
    }))

    render(<App />)
    const retry = await screen.findByRole('button', { name: 'Try again' })
    fireEvent.click(retry)
    fireEvent.click(retry)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())

    await act(async () => { finishSlowRetry(json({}, 503)) })
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New request/ })).toBeEnabled()
  })

  it('remembers that the introduction was dismissed', async () => {
    mockApi()
    const { unmount } = render(<App />)
    await screen.findByRole('button', { name: 'Approve & route' })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss introduction' }))
    unmount()
    render(<App />)
    await screen.findByRole('button', { name: 'Approve & route' })
    expect(screen.queryByRole('button', { name: 'Dismiss introduction' })).not.toBeInTheDocument()
  })
})
