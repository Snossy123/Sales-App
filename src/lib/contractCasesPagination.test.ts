import { describe, expect, it } from 'vitest'
import { mergeUniqueCaseRows } from './contractCasesPagination'

describe('mergeUniqueCaseRows', () => {
  it('deduplicates rows by id and preserves exact backend order across batches', () => {
    const pages = [
      { data: [{ id: 10, label: 'a' }, { id: 11, label: 'b' }] },
      { data: [{ id: 11, label: 'b-dup' }, { id: 12, label: 'c' }] },
      { data: [{ id: 13, label: 'd' }, { id: 10, label: 'a-dup' }] },
    ]

    const merged = mergeUniqueCaseRows(pages)
    expect(merged.map((r) => r.id)).toEqual([10, 11, 12, 13])
    expect(merged[1].label).toBe('b')
  })

  it('handles empty or undefined pages cleanly', () => {
    expect(mergeUniqueCaseRows(undefined)).toEqual([])
    expect(mergeUniqueCaseRows([])).toEqual([])
    expect(mergeUniqueCaseRows([{ data: [] }, undefined])).toEqual([])
  })
})
