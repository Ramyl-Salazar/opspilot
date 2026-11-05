import { describe, expect, it } from 'vitest'

import { offlineRequests, sampleMessages } from './data'
import { formatRelative, median, percent } from './format'

describe('offline sample', () => {
  const requests = offlineRequests(Date.parse('2026-11-05T12:00:00Z'))

  it('keeps identifiers unique and confidence values bounded', () => {
    expect(new Set(requests.map((request) => request.id)).size).toBe(requests.length)
    expect(requests.every((request) => request.confidence >= 0 && request.confidence <= 100)).toBe(true)
  })

  it('provides review evidence for every request', () => {
    expect(requests.every((request) => request.summary && request.documentExcerpt && request.rationale && request.fields.length > 0)).toBe(true)
  })

  it('dates requests relative to now', () => {
    expect(requests[0].receivedAt).toBe('2026-11-05T11:52:00.000Z')
    expect(requests[0].reviewedAt).toBeNull()
  })

  it('offers samples that pass API validation', () => {
    expect(sampleMessages.every((sample) => sample.title.length >= 4 && sample.requester.length >= 2 && sample.content.length >= 12)).toBe(true)
  })
})

describe('formatting', () => {
  const now = Date.parse('2026-11-05T12:00:00Z')

  it.each([
    ['2026-11-05T11:59:40Z', 'Just now'],
    ['2026-11-05T11:52:00Z', '8 min ago'],
    ['2026-11-05T09:00:00Z', '3 hr ago'],
    ['2026-11-04T09:00:00Z', 'Yesterday'],
    ['2026-11-01T12:00:00Z', '4 days ago'],
  ])('describes %s as %s', (value, expected) => {
    expect(formatRelative(value, now)).toBe(expected)
  })

  it('handles missing and even medians', () => {
    expect(median([])).toBeNull()
    expect(median([1, 9, 3, 5])).toBe(4)
    expect(percent(null)).toBe('n/a')
    expect(percent(0.958)).toBe('96%')
  })
})
