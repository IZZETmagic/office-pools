// Histories come from several tables. This puts them in one list, newest first, a page at a time.

export const PAGE = 50

/** `next` is the time of the last row shown when there are more after it. */
export function mergeLog<T extends { at: string }>(lists: T[][], limit = PAGE): { rows: T[]; next: string | null } {
  const all = lists.flat().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const rows = all.slice(0, limit)
  return { rows, next: all.length > limit ? rows[rows.length - 1].at : null }
}

/** The "before" a page asks for. Goes into a database filter, so only a real time gets through. */
export function cursorFrom(value: string | null): string | null {
  return value && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null
}
