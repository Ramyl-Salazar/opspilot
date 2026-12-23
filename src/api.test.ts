import { afterEach, describe, expect, it, vi } from 'vitest'

import { getActivity, getRequests } from './api'

describe('session refresh', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    window.sessionStorage.clear()
  })

  it('reuses a refreshed session when another expired response arrives later', async () => {
    window.sessionStorage.setItem('opspilot-demo-token', 'expired-token')
    let releaseActivity: (response: Response) => void = () => {}
    const delayedActivity = new Promise<Response>((resolve) => { releaseActivity = resolve })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, options?: RequestInit): Promise<Response> => {
      const path = String(input)
      const token = new Headers(options?.headers).get('Authorization')
      if (path === '/api/auth/demo') return Response.json({ token: 'fresh-token' })
      if (token === 'Bearer expired-token') {
        return path === '/api/activity' ? delayedActivity : new Response(null, { status: 401 })
      }
      if (token === 'Bearer fresh-token') return Response.json(path === '/api/activity' ? [] : [])
      throw new Error(`Unexpected request: ${path} with ${token}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const requests = getRequests()
    const activity = getActivity()
    await vi.waitFor(() => expect(window.sessionStorage.getItem('opspilot-demo-token')).toBe('fresh-token'))
    releaseActivity(new Response(null, { status: 401 }))

    expect(await requests).toEqual({ items: [], offline: false })
    expect(await activity).toEqual([])
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/auth/demo')).toHaveLength(1)
    expect(window.sessionStorage.getItem('opspilot-demo-token')).toBe('fresh-token')
  })
})
