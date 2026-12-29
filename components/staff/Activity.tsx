'use client'

import { useState } from 'react'
import { LogList, PageHead, Pills } from './parts'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'staff', label: 'Staff' },
  { key: 'admins', label: 'Pool admins' },
  { key: 'people', label: 'People' },
  { key: 'pools', label: 'Pools' },
] as const
type Filter = (typeof FILTERS)[number]['key']

export function Activity() {
  const [filter, setFilter] = useState<Filter>('all')
  return (
    <>
      <PageHead title="Activity log" />
      <Pills<Filter> label="Show" options={[...FILTERS]} value={filter} onPick={setFilter} />
      <LogList key={filter} path={`/activity?filter=${filter}`} />
    </>
  )
}
