import { SITE, type BannerLink } from '@/lib/banner/page'
import { greeting, paragraph } from './components'
import { brandedTemplate } from './templates'

const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/**
 * The email /staff sends to everyone: the server sends exactly this, and the preview shows it.
 * What staff type is text, never HTML. Resend fills in the first name and the unsubscribe link.
 */
export function broadcastEmail(m: { title: string; body: string; link: BannerLink | null }, firstName = '{{{contact.first_name|there}}}'): string {
  return brandedTemplate({
    preheader: safe(m.body),
    heading: safe(m.title),
    body: greeting(firstName) + paragraph(safe(m.body)),
    ...(m.link && { ctaText: safe(m.link.label), ctaUrl: safe(SITE + m.link.path) }),
    unsubscribeUrl: '{{{RESEND_UNSUBSCRIBE_URL}}}',
  })
}
