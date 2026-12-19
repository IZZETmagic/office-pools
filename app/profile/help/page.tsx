// Profile → Help & Legal. The app's four rows, in the app's words (mobile/app/settings/help.tsx),
// each opening the website's own page.

import Link from 'next/link'

import { Icon } from '@/components/ui/Icon'
import { doorById } from '@/lib/profile/doors'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

const LINKS = [
  { label: 'FAQs', href: '/faq', icon: 'questionmark.circle.fill', desc: 'How pools, picks and scoring work' },
  { label: 'Privacy Policy', href: '/privacy', icon: 'hand.raised.fill', desc: 'What we collect and why' },
  { label: 'Terms & Conditions', href: '/terms', icon: 'doc.text.fill', desc: 'The rules of using SportPool' },
  { label: 'Contact Us', href: '/contact', icon: 'envelope.fill', desc: 'Questions, bugs and feedback' },
] as const

export default async function HelpPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('help')} isSuperAdmin={me.is_super_admin}>
      <ul className="rounded-card bg-surface divide-y divide-border-subtle overflow-hidden">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-mist/40 transition-colors">
              <span className="w-9 h-9 rounded-chip bg-mist flex items-center justify-center shrink-0 text-muted">
                <Icon name={l.icon} size={17} weight="semibold" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-16 font-bold text-ink">{l.label}</span>
                <span className="block text-12 text-muted">{l.desc}</span>
              </span>
              <Icon name="chevron.right" size={12} weight="semibold" className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </DoorPage>
  )
}
