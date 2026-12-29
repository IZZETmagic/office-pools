'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { Wordmark } from '@/components/ui/Wordmark'
import type { Me } from '@/lib/staff/types'
import { cn } from '@/lib/utils/cn'
import { StaffLink, useStaff } from './data'

type Group = { title?: string; /** Only a super admin sees it. */ boss?: boolean; items: Array<{ to: string; label: string; icon: string }> }
const MENU: Group[] = [
  { items: [{ to: '', label: 'Home', icon: 'house.fill' }] },
  { title: 'Waiting on us', items: [{ to: '/reports', label: 'Reports', icon: 'exclamationmark.triangle' }] },
  { title: 'Reach people', boss: true, items: [{ to: '/broadcast', label: 'Broadcast', icon: 'paperplane.fill' }] },
  { title: 'Numbers', boss: true, items: [{ to: '/dashboard', label: 'Dashboard', icon: 'chart.bar' }, { to: '/finance', label: 'Finance', icon: 'dollarsign.circle' }] },
  { title: 'Record', items: [{ to: '/activity', label: 'Activity log', icon: 'clock.arrow.circlepath' }, { to: '/health', label: 'System health', icon: 'chart.xyaxis.line' }] },
  { title: 'Team', boss: true, items: [{ to: '/staff', label: 'Staff and roles', icon: 'person.2.fill' }] },
]
const round = 'grid size-11 place-items-center rounded-control text-ink transition-colors hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40'

export function Shell({ me, path, onSignOut, children }: { me: Me; path: string; onSignOut: () => void; children: ReactNode }) {
  const { waiting } = useStaff()
  // Open for one address only, so going anywhere closes it
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === path
  const menu = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const back = opener.current
    menu.current?.querySelector<HTMLElement>('a, button')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenAt(null)
    document.addEventListener('keydown', onKey)
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = ''
      back?.focus()
    }
  }, [open])

  return (
    <div className="flex min-h-dvh w-full flex-col bg-snow text-sm font-medium text-ink min-[900px]:flex-row">
      <header className="sticky top-0 z-20 flex h-15 items-center justify-between bg-surface px-2 shadow-card min-[900px]:hidden dark:border-b dark:border-border-default dark:shadow-none">
        <button ref={opener} type="button" aria-label="Menu" aria-expanded={open} onClick={() => setOpenAt(path)} className={round}>
          <Icon name="line.3.horizontal" size={22} />
        </button>
        <StaffLink to="" aria-label="SportPool staff home"><Wordmark size={22} /></StaffLink>
        <span className="w-11" />
      </header>
      {open && <div aria-hidden="true" onClick={() => setOpenAt(null)} className="fixed inset-0 z-30 bg-black/45 min-[900px]:hidden" />}
      <aside
        ref={menu}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex h-dvh w-[min(300px,86vw)] flex-col gap-4 overflow-y-auto border-r border-border-subtle bg-surface px-3 py-5 transition-transform motion-reduce:transition-none',
          'min-[900px]:visible min-[900px]:sticky min-[900px]:top-0 min-[900px]:w-64 min-[900px]:shrink-0 min-[900px]:translate-x-0',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-3">
          <StaffLink to="" className="flex items-center gap-2"><Wordmark size={24} /><Badge>Staff</Badge></StaffLink>
          <button type="button" aria-label="Close menu" onClick={() => setOpenAt(null)} className={cn(round, 'min-[900px]:hidden')}><Icon name="xmark" size={20} /></button>
        </div>
        <nav aria-label="Staff">
          {MENU.filter((g) => !g.boss || me.role === 'super_admin').map((group, i) => (
            <div key={group.title ?? i} className={cn(i > 0 && 'mt-4')}>
              {group.title && <h2 className="t-caption px-3 pb-1.5 text-muted">{group.title}</h2>}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((m) => {
                  const on = m.to === path
                  const n = m.to === '/reports' ? waiting?.waiting ?? 0 : 0
                  return (
                    <li key={m.to}>
                      <StaffLink
                        to={m.to}
                        aria-current={on ? 'page' : undefined}
                        onClick={() => setOpenAt(null)}
                        className={cn('flex items-center gap-3 rounded-control p-3 font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40', on ? 'bg-primary-600/12 text-primary-800' : 'text-ink hover:bg-mist')}
                      >
                        <Icon name={m.icon} size={20} />
                        <span className="flex-1">{m.label}</span>
                        {n > 0 && <Badge variant="yellow">{n}<span className="sr-only"> waiting</span></Badge>}
                      </StaffLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 border-t border-border-subtle px-3 pt-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{me.name}</span>
            <span className="block text-13 text-muted">{me.role === 'super_admin' ? 'Super admin' : 'Support'}</span>
          </span>
          <button type="button" aria-label="Sign out" onClick={onSignOut} className={round}><Icon name="rectangle.portrait.and.arrow.right" size={20} /></button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 pt-5 pb-10 min-[900px]:px-10 min-[900px]:pt-8 min-[900px]:pb-14">
        <div className="flex max-w-[70rem] flex-col gap-5">{children}</div>
      </main>
    </div>
  )
}
