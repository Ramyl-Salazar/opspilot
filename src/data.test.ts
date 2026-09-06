import { describe, expect, it } from 'vitest'

import { seedRequests } from './data'

describe('seed request data', () => {
  it('keeps identifiers unique and confidence values bounded', () => {
    expect(new Set(seedRequests.map((request) => request.id)).size).toBe(seedRequests.length)
    expect(seedRequests.every((request) => request.confidence >= 0 && request.confidence <= 100)).toBe(true)
  })

  it('provides review evidence for every request', () => {
    expect(seedRequests.every((request) => request.summary && request.documentExcerpt && request.fields.length > 0)).toBe(true)
  })
})
