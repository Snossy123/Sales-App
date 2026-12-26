export interface ContractCasesCounts {
  open: number
  preliminary: number
  sla: number
  today: number
}

export interface ContractCasesCursorPage<T extends { id: number }> {
  data: T[]
  total: number
  per_page: number
  has_more: boolean
  next_cursor: string | null
  counts?: ContractCasesCounts
}

/**
 * Merge cursor-paginated pages in exact backend order while deduplicating by id.
 * Never re-sorts on batch arrival so scroll position never jumps.
 */
export function mergeUniqueCaseRows<T extends { id: number }>(
  pages: Array<{ data?: T[] } | undefined> | undefined,
): T[] {
  if (!pages || pages.length === 0) return []
  const seen = new Set<number>()
  const merged: T[] = []
  for (const page of pages) {
    for (const row of page?.data ?? []) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      merged.push(row)
    }
  }
  return merged
}
