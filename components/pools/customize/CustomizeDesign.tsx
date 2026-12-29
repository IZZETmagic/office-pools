'use client'

// =============================================================
// Customize Design — the website's pages (build plan step 4, option B)
// =============================================================
// Ryan, 2026-12-20: option B, "a short menu" — a preview, then three rows showing what's set (Logo and
// name · Colours · Landing page), each opening its own screen with only those settings, its own
// preview and its own Save. "Reset to SportPool look" sits apart. Desktop: the menu, the open part and
// the preview side by side, opening on Logo and name. Copy is minimal: labels and values; sentences
// only for an error or a confirm. Mockups: https://claude.ai/artifact/BNWJHX8XJdv9rsQPz1fzkP (Journey,
// More screens).
//
// Phones and desktops are drawn from the same state; CSS picks the layout (`lg`), so there is no
// flash of the wrong one and both widths ship together.
// =============================================================

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BrandMark } from '@/components/pools/cardParts'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import {
  ACCENT_SWATCHES,
  LIGHT_DESIGNS_OPEN,
  LOGO_MAX_BYTES,
  LOGO_TYPES,
  MAIN_SWATCHES,
  MIN_TEXT_CONTRAST,
  NAME_MAX,
  PRIZE_MAX,
  SLUG_MAX,
  closestReadable,
  colourName,
  normalizeHex,
  resolveDesign,
  whiteContrast,
  whiteIsReadableOn,
  type DesignPatch,
} from '@/lib/pools/design'
import type { WebPoolCard } from '@/lib/pools/webCard'
import { PreviewPanel, type PreviewTab } from './Previews'
import { savedFromRow, type CustomizePart, type SavedDesign } from './types'

const TITLE: Record<CustomizePart, string> = { look: 'Logo and name', colours: 'Colours', landing: 'Landing page' }
const EMOJIS = ['⚽', '🏆', '🍺', '🌊', '🦁'] as const
const MEDAL = ['#F5C518', '#AEB6CC', '#CD7F32'] as const

type Draft = {
  name: string
  emoji: string | null
  logoUrl: string | null
  /** What's typed in the hex boxes; the colour is only taken when it is one. */
  colorText: string
  accentText: string
  slug: string
  prizes: [string, string, string]
  landingOn: boolean
  showDescription: boolean
}

function draftFrom(s: SavedDesign): Draft {
  return {
    name: s.name ?? '',
    emoji: s.emoji,
    logoUrl: s.logoUrl,
    colorText: s.color ?? '',
    accentText: s.accent ?? '',
    slug: s.slug ?? '',
    prizes: [s.prizes[0] ?? '', s.prizes[1] ?? '', s.prizes[2] ?? ''],
    landingOn: s.landingOn,
    showDescription: s.showDescription,
  }
}

/** What one screen's Save sends: only its own settings. */
function patchFor(part: CustomizePart, d: Draft): DesignPatch {
  if (part === 'look') return { name: d.name.trim() || null, emoji: d.emoji, logoUrl: d.logoUrl }
  if (part === 'colours') return { color: normalizeHex(d.colorText), accent: normalizeHex(d.accentText) }
  return {
    landingOn: d.landingOn,
    slug: d.slug.trim().toLowerCase() || null,
    prizes: d.prizes.map((p) => p.trim() || null),
    showDescription: d.showDescription,
  }
}

/** For "You changed … Those changes will be lost." */
function changes(part: CustomizePart, d: Draft, s: Draft): string[] {
  const out: string[] = []
  const diff = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
  if (part === 'look') {
    if (diff(d.logoUrl, s.logoUrl)) out.push('the logo')
    if (diff(d.emoji, s.emoji)) out.push('the emoji')
    if (diff(d.name.trim(), s.name.trim())) out.push('the banner name')
  } else if (part === 'colours') {
    if (diff(normalizeHex(d.colorText), normalizeHex(s.colorText))) out.push('the main colour')
    if (diff(normalizeHex(d.accentText), normalizeHex(s.accentText))) out.push('the accent')
  } else {
    if (d.landingOn !== s.landingOn) out.push('the switch')
    if (diff(d.slug.trim(), s.slug.trim())) out.push('the web address')
    if (diff(d.prizes.map((p) => p.trim()), s.prizes.map((p) => p.trim()))) out.push('the prizes')
    if (d.showDescription !== s.showDescription) out.push('the description setting')
  }
  return out
}

const listed = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

type Props = {
  poolId: string
  poolName: string
  poolDescription: string | null
  memberCount: number
  /** null: the menu on phones, Logo and name on desktop. */
  part: CustomizePart | null
  saved: SavedDesign
  previewCard: WebPoolCard
  landingAllowed: boolean
  /** A super admin who came from Super Admin → Customize Design: the way out goes back there. */
  fromAdmin?: boolean
  /** Opened by a member of staff, inside /staff: their own calls and way out, and why, sent with each save. */
  staff?: { api: string; base: string; exit: { href: string; label: string }; why: string; onSaved: () => void }
}

export function CustomizeDesign({ poolId, poolName, poolDescription, memberCount, part, saved: savedProp, previewCard, landingAllowed, fromAdmin = false, staff }: Props) {
  const router = useRouter()
  const { showToast } = useToast()
  // `from=admin` rides along between the menu and its parts, so the way out stays the same.
  const keep = fromAdmin ? '?from=admin' : ''
  const base = staff?.base ?? `/pools/${poolId}/customize`
  const api = staff?.api ?? `/api/pools/${poolId}/design`
  const exit = staff ? staff.exit : fromAdmin
    ? { href: '/admin/super?tab=design', label: 'Super Admin' }
    : { href: `/pools/${poolId}?tab=settings`, label: 'Settings' }
  const open: CustomizePart = part ?? 'look'

  const [saved, setSaved] = useState(savedProp)
  const [draft, setDraft] = useState(() => draftFrom(savedProp))
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [upload, setUpload] = useState<{ pct: number } | null>(null)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  const savedDraft = useMemo(() => draftFrom(saved), [saved])
  const changed = changes(open, draft, savedDraft)
  const dirty = changed.length > 0
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  // A browser close or reload with unsaved changes asks first; in-page links ask through `go`.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const go = (href: string) => (e: React.MouseEvent) => {
    if (!dirty) return
    e.preventDefault()
    setLeaveTo(href)
  }

  // ── the design as it stands on screen (saved, with this screen's changes) ──
  const color = normalizeHex(draft.colorText)
  const accent = normalizeHex(draft.accentText)
  // The one rule (lib/pools/design.ts): any part saved makes a design; what isn't set falls back.
  const brand: NonNullable<WebPoolCard['brand']> | null = resolveDesign({
    brand_name: draft.name,
    brand_color: color,
    brand_accent: accent,
    brand_logo_url: draft.logoUrl,
    brand_emoji: draft.emoji,
  }, previewCard.externalLeagueId)

  // ── checks made before anything is sent ──
  const colourError =
    draft.colorText.trim() && !color
      ? 'A colour like #0F2A44.'
      : color && !LIGHT_DESIGNS_OPEN && !whiteIsReadableOn(color)
        ? `White writing is hard to read on this colour (${whiteContrast(color).toFixed(1)} : 1, it needs ${MIN_TEXT_CONTRAST}). Pick a darker one.`
        : null
  const accentError = draft.accentText.trim() && !accent ? 'A colour like #E3A12B.' : null
  const blocked = (open === 'colours' && (!!colourError || !!accentError)) || (open === 'look' && !!upload)

  async function save() {
    if (!dirty || blocked || saving) return
    setSaving(true)
    setErrors({})
    setSuggestions([])
    try {
      const res = await fetch(api, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...patchFor(open, draft), ...(staff && { why: staff.why }) }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrors(json.errors ?? { body: 'Could not save. Try again.' })
        setSuggestions(Array.isArray(json.suggestions) ? json.suggestions : [])
        return
      }
      const next = savedFromRow(json.design)
      setSaved(next)
      setDraft(draftFrom(next))
      showToast(memberCount > 1 ? `Saved. ${staff ? 'All' : 'Your'} ${memberCount} members see the new design now.` : 'Saved.', 'success')
      if (staff) staff.onSaved()
      else router.refresh()
    } catch {
      setErrors({ body: 'Could not save. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  async function reset() {
    setResetting(true)
    try {
      const res = await fetch(api, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true, ...(staff && { why: staff.why }) }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast(json.errors?.body ?? 'Could not reset. Try again.', 'error')
        return
      }
      const next = savedFromRow(json.design)
      setSaved(next)
      setDraft(draftFrom(next))
      setResetOpen(false)
      showToast('Back to the SportPool look.', 'success')
      if (part) router.push(base + keep)
      if (staff) staff.onSaved()
      else router.refresh()
    } finally {
      setResetting(false)
    }
  }

  function pickLogo(file: File) {
    setErrors((e) => ({ ...e, logoUrl: undefined }))
    const mb = (file.size / 1024 / 1024).toFixed(1)
    const ext = (file.name.split('.').pop() ?? '').toUpperCase()
    const badType = !(LOGO_TYPES as readonly string[]).includes(file.type)
    const tooBig = file.size > LOGO_MAX_BYTES
    if (badType || tooBig) {
      const what = badType && tooBig ? `That picture is ${mb} MB and a ${ext} file.` : tooBig ? `That picture is ${mb} MB.` : `That’s a ${ext || 'different'} file.`
      const keep = draft.logoUrl ? ' Your current logo stays until a new one uploads.' : ''
      setErrors((e) => ({ ...e, logoUrl: `${what} Use a PNG, JPG or WebP up to 2 MB.${keep}` }))
      return
    }
    const form = new FormData()
    form.append('file', file)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${api}/logo`)
    xhr.upload.onprogress = (e) => e.lengthComputable && setUpload({ pct: Math.round((e.loaded / e.total) * 100) })
    xhr.onload = () => {
      setUpload(null)
      let json: { url?: string; error?: string; errors?: { logoUrl?: string } } = {}
      try {
        json = JSON.parse(xhr.responseText)
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && json.url) {
        setDraft((d) => ({ ...d, logoUrl: json.url!, emoji: null }))
      } else {
        setErrors((e) => ({ ...e, logoUrl: json.errors?.logoUrl ?? json.error ?? 'Could not upload. Try again.' }))
      }
    }
    xhr.onerror = () => {
      setUpload(null)
      setErrors((e) => ({ ...e, logoUrl: 'Could not upload. Try again.' }))
    }
    setUpload({ pct: 0 })
    xhr.send(form)
  }

  // ── pieces ──
  const previewTabs = (p: CustomizePart | 'menu'): PreviewTab[] => {
    // A Showdown pool's own page keeps SportPool's look (Ryan, 2026-12-20), so it has no "Pool page" preview.
    const page: PreviewTab[] = previewCard.leagueMode === 'showdown' ? [] : ['Pool page']
    const all: PreviewTab[] = ['Pool card', 'Home card', ...page, ...(landingAllowed ? (['Landing page'] as PreviewTab[]) : [])]
    if (p === 'colours') return ['Pool card', 'Home card', ...page]
    if (p === 'landing') return ['Landing page']
    return all
  }
  const preview = (p: CustomizePart | 'menu') => (
    <PreviewPanel
      tabs={previewTabs(p)}
      card={previewCard}
      brand={brand}
      landing={{
        poolName,
        memberCount,
        description: draft.showDescription ? poolDescription : null,
        slug: draft.slug.trim() || null,
        prizes: draft.prizes,
      }}
    />
  )

  const savedBrand = resolveDesign({
    brand_name: saved.name,
    brand_color: saved.color,
    brand_accent: saved.accent,
    brand_logo_url: saved.logoUrl,
    brand_emoji: saved.emoji,
  }, previewCard.externalLeagueId)
  const rowValue: Record<CustomizePart, string> = {
    look: saved.name ?? (saved.logoUrl ? 'Logo' : saved.emoji ?? 'Not set'),
    colours: [colourName(saved.color), colourName(saved.accent)].filter(Boolean).join(' · ') || 'Not set',
    landing: saved.slug ? `${saved.landingOn ? 'On' : 'Off'} · ${saved.slug}` : 'Off',
  }
  const rowIcon: Record<CustomizePart, React.ReactNode> = {
    look: savedBrand && (saved.logoUrl || saved.emoji) ? <BrandMark brand={savedBrand} size={26} pad={3} fallback={poolName} /> : <IconTile icon="photo.on.rectangle" />,
    colours: (
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 grid-cols-2 overflow-hidden rounded-[9px] border border-border-default">
        <span style={{ background: saved.color ?? 'var(--color-mist)' }} />
        <span style={{ background: saved.accent ?? saved.color ?? 'var(--color-mist)' }} />
      </span>
    ),
    landing: <IconTile icon="link" />,
  }
  const parts: CustomizePart[] = landingAllowed ? ['look', 'colours', 'landing'] : ['look', 'colours']
  const menu = (selected: CustomizePart | null) => (
    <nav aria-label="Customize" className="overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle">
      {parts.map((k, i) => (
        <Link
          key={k}
          href={`${base}/${k}${keep}`}
          onClick={go(`${base}/${k}${keep}`)}
          aria-current={selected === k ? 'page' : undefined}
          className={`flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-mist/60 ${i ? 'border-t border-border-subtle' : ''} ${selected === k ? 'bg-primary-600/10' : ''}`}
        >
          {rowIcon[k]}
          <span className="min-w-0 flex-1">
            <span className="block text-base font-extrabold text-ink">{TITLE[k]}</span>
            <span className="mt-0.5 block truncate text-sm text-muted">{rowValue[k]}</span>
          </span>
          <Icon name="chevron.right" size={16} weight="semibold" className="text-muted" />
        </Link>
      ))}
    </nav>
  )
  const canReset = !!savedBrand || (saved.landingOn && !!saved.slug)
  const resetRow = canReset ? (
    <div className="overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle">
      <button type="button" onClick={() => setResetOpen(true)} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left hover:bg-mist/60">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-danger-500/12 text-red-text">
          <Icon name="arrow.uturn.left" size={15} weight="semibold" />
        </span>
        <span className="flex-1 text-base font-extrabold text-red-text">Reset to SportPool look</span>
      </button>
    </div>
  ) : null

  const fields = (p: CustomizePart, id: string) => {
    if (p === 'look') {
      const mark = { name: draft.name.trim() || poolName, color: brand?.color ?? color ?? '#1B2340', accent, logoUrl: draft.logoUrl, emoji: draft.emoji }
      return (
        <>
          <Section label="Logo">
            <div className="flex items-center gap-3.5">
              <span className="rounded-[14px] bg-[#1B2340] p-1.5">
                <BrandMark brand={mark} size={52} pad={4} league={previewCard.externalLeagueId} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {upload ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="h-2 overflow-hidden rounded-pill bg-mist">
                      <span className="block h-full bg-primary-600 transition-[width]" style={{ width: `${upload.pct}%` }} />
                    </div>
                    <span className="t-body text-muted">Uploading… {upload.pct}%</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center rounded-control bg-mist px-3.5 text-sm font-bold text-ink hover:bg-silver focus-within:ring-2 focus-within:ring-primary-600/40">
                      {draft.logoUrl ? 'Change' : 'Upload'}
                      <input
                        type="file"
                        accept={LOGO_TYPES.join(',')}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) pickLogo(f)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {draft.logoUrl && (
                      <Button type="button" variant="secondary" size="sm" className="text-muted" onClick={() => set('logoUrl', null)}>
                        Remove
                      </Button>
                    )}
                  </div>
                )}
                <span className="t-body text-muted">PNG, JPG, WebP · 2 MB</span>
              </div>
            </div>
            <FieldError text={errors.logoUrl} />
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="t-body text-muted">Or an emoji</span>
              <span className="flex gap-1.5" role="group" aria-label="Emoji">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    aria-pressed={draft.emoji === e && !draft.logoUrl}
                    onClick={() => setDraft((d) => ({ ...d, emoji: d.emoji === e && !d.logoUrl ? null : e, logoUrl: null }))}
                    className={`grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-mist text-base ${
                      draft.emoji === e && !draft.logoUrl ? 'ring-2 ring-primary-600' : 'hover:bg-silver'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </span>
            </div>
            <FieldError text={errors.emoji} />
          </Section>
          <Rule />
          <Section label="Banner name" htmlFor={`${id}-name`}>
            <input
              id={`${id}-name`}
              type="text"
              value={draft.name}
              maxLength={NAME_MAX}
              onChange={(e) => set('name', e.target.value)}
              aria-invalid={!!errors.name}
              className={`${FIELD} w-full`}
            />
            <FieldError text={errors.name} />
          </Section>
        </>
      )
    }

    if (p === 'colours') {
      // A light colour now gets dark words (light designs, step 5): no darker shade to offer while it's open.
      const closest = LIGHT_DESIGNS_OPEN ? null : closestReadable(color)
      return (
        <ColourTabs
          main={{
            value: color,
            text: draft.colorText,
            onText: (v) => set('colorText', v),
            error: colourError ?? errors.color ?? null,
            readable: !!color && !colourError,
          }}
          accent={{
            value: accent,
            text: draft.accentText,
            onText: (v) => set('accentText', v),
            error: accentError ?? errors.accent ?? null,
          }}
          closest={closest}
          onClosest={(h) => set('colorText', h)}
        />
      )
    }

    return (
      <LandingFields
        id={id}
        draft={draft}
        set={set}
        saved={saved}
        errors={errors}
        suggestions={suggestions}
        onSuggest={(s) => set('slug', s)}
        api={api}
      />
    )
  }

  const card = (p: CustomizePart, id: string) => (
    <section className="flex flex-col gap-4 rounded-card bg-surface p-[18px] shadow-card dark:shadow-none dark:border dark:border-border-subtle">
      {fields(p, id)}
      <FieldError text={errors.body} />
    </section>
  )

  const back = (href: string, label: string) => (
    <Link href={href} onClick={go(href)} className="inline-flex items-center gap-1 text-sm font-bold text-primary-text">
      <Icon name="chevron.left" size={14} weight="semibold" />
      {label}
    </Link>
  )

  const resetText =
    `${poolName} loses its logo, colours and banner name${memberCount > 1 ? `, for all ${memberCount} members` : ''}.` +
    (saved.slug && saved.landingOn
      ? ` ${staff ? 'The' : 'Your'} landing page turns off, but sportpool.io/play/${saved.slug} stays ${staff ? 'the pool’s' : 'yours'}, so its links work again if ${staff ? 'it’s turned' : 'you turn it'} back on.`
      : '')

  // The staff pages have a menu down the side and their own <main>, so side by side needs a wider screen
  const Frame = staff ? 'div' : 'main'
  return (
    <Frame className={staff ? undefined : 'mx-auto max-w-6xl px-4 pb-12 pt-4 sm:px-6 lg:pt-7'}>
      {/* ── Phones: the menu, or one part on its own ── */}
      <div className={staff ? 'min-[1360px]:hidden' : 'lg:hidden'}>
        {part === null ? (
          <div className="flex flex-col gap-3.5">
            {back(exit.href, exit.label)}
            <h1 className="text-3xl font-black text-ink">Customize Design</h1>
            {preview('menu')}
            {menu(null)}
            {resetRow}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {back(base + keep, 'Customize Design')}
            <h1 className="text-3xl font-black text-ink">{TITLE[open]}</h1>
            {preview(open)}
            {card(open, 'm')}
            <div className="sticky bottom-0 -mx-4 border-t border-border-default bg-surface/95 px-4 pb-[18px] pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur">
              <Button type="button" fullWidth onClick={save} disabled={!dirty || blocked} loading={saving}>
                Save
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Desktop: the menu, the open part and the preview, side by side ── */}
      <div className={staff ? 'hidden min-[1360px]:block' : 'hidden lg:block'}>
        {back(exit.href, exit.label)}
        <div className="mb-6 mt-2.5 flex items-end justify-between gap-4">
          <h1 className="text-3xl font-black text-ink">Customize Design</h1>
          <Button type="button" className="min-w-[140px]" onClick={save} disabled={!dirty || blocked} loading={saving}>
            Save
          </Button>
        </div>
        <div className="grid grid-cols-[300px_minmax(0,1fr)_400px] items-start gap-6">
          <div className="flex flex-col gap-3.5">
            {menu(open)}
            {resetRow}
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="t-section-header text-ink">{TITLE[open]}</h2>
            {card(open, 'd')}
          </div>
          <aside className="sticky top-24">{preview(open)}</aside>
        </div>
      </div>

      <Modal isOpen={leaveTo !== null} onClose={() => setLeaveTo(null)} size="sm">
        <Confirm
          title="Leave without saving?"
          text={`You changed ${listed(changed)}. Those changes will be lost.`}
          primary={{ label: 'Keep editing', onClick: () => setLeaveTo(null) }}
          secondary={{
            label: 'Leave without saving',
            onClick: () => {
              const to = leaveTo!
              setDraft(savedDraft)
              setLeaveTo(null)
              router.push(to)
            },
          }}
        />
      </Modal>

      <Modal isOpen={resetOpen} onClose={() => setResetOpen(false)} size="sm">
        <Confirm
          title="Go back to the SportPool look?"
          text={resetText}
          primary={{ label: 'Go back to the SportPool look', onClick: reset, danger: true, loading: resetting }}
          secondary={{ label: 'Cancel', onClick: () => setResetOpen(false) }}
        />
      </Modal>
    </Frame>
  )
}

// ── the Landing page screen ─────────────────────────────────────────────────────────────────────

function LandingFields({
  id,
  draft,
  set,
  saved,
  errors,
  suggestions,
  onSuggest,
  api,
}: {
  id: string
  draft: Draft
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void
  saved: SavedDesign
  errors: Partial<Record<string, string>>
  suggestions: string[]
  onSuggest: (s: string) => void
  api: string
}) {
  const slug = draft.slug.trim().toLowerCase()
  const [check, setCheck] = useState<{ slug: string; available: boolean; error?: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Is the address free? Asked a moment after typing stops; the saved one is the pool's own.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    if (!slug || slug === saved.slug) return
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`${api}?slug=${encodeURIComponent(slug)}`)
        const json = await res.json()
        setCheck({ slug, available: !!json.available, error: json.error })
      } catch {}
    }, 400)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [slug, saved.slug, api])

  const current = check?.slug === slug ? check : null
  const ok = !!slug && (slug === saved.slug || current?.available === true)
  const slugError = errors.slug ?? (current && !current.available ? current.error : undefined)
  const live = saved.slug && saved.landingOn ? `https://sportpool.io/play/${saved.slug}` : null

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-base font-extrabold text-ink">{draft.landingOn ? 'On' : 'Off'}</p>
          <p className="t-body mt-0.5 text-muted">Public · anyone with the link</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.landingOn}
          aria-label="Landing page"
          onClick={() => set('landingOn', !draft.landingOn)}
          className={`relative h-[30px] w-[52px] shrink-0 rounded-pill transition-colors ${draft.landingOn ? 'bg-success-fill' : 'bg-silver'}`}
        >
          <span className={`absolute top-[3px] h-6 w-6 rounded-pill bg-white shadow transition-[left] ${draft.landingOn ? 'left-[25px]' : 'left-[3px]'}`} />
        </button>
      </div>
      <FieldError text={errors.landingOn} />
      <Rule />
      <Section label="Web address" htmlFor={`${id}-slug`}>
        <div className={`flex h-[46px] items-center overflow-hidden rounded-control bg-mist ${slugError ? 'ring-1 ring-danger-500' : ''}`}>
          <span className="whitespace-nowrap pl-3.5 pr-0.5 text-base font-semibold text-muted">sportpool.io/play/</span>
          <input
            id={`${id}-slug`}
            type="text"
            value={draft.slug}
            maxLength={SLUG_MAX}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => set('slug', e.target.value.toLowerCase())}
            aria-invalid={!!slugError}
            className="h-full min-w-0 flex-1 bg-transparent text-base font-bold text-ink outline-none"
          />
          {ok && !slugError && (
            <span className="grid place-items-center px-3.5 text-green-text" aria-label="Available">
              <Icon name="checkmark.circle.fill" size={18} solid />
            </span>
          )}
        </div>
        <FieldError text={slugError} />
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-body text-muted">Free:</span>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onSuggest(s)} className="rounded-pill bg-mist px-3 py-1 text-sm font-bold text-ink hover:bg-silver">
                {s}
              </button>
            ))}
          </div>
        )}
        {live && (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => navigator.clipboard?.writeText(live)}>
              Copy link
            </Button>
            <Button variant="secondary" size="sm" href={`/play/${saved.slug}`} target="_blank" rel="noopener">
              Open
              <Icon name="arrow.up.right" size={12} weight="semibold" />
            </Button>
          </div>
        )}
      </Section>
      <Rule />
      <Section label="Prizes">
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2.5">
              <span aria-hidden="true" className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-pill t-detail font-black text-[#121520]" style={{ background: MEDAL[i] }}>
                {i + 1}
              </span>
              <input
                aria-label={`${['1st', '2nd', '3rd'][i]} prize`}
                type="text"
                value={draft.prizes[i]}
                maxLength={PRIZE_MAX}
                onChange={(e) => {
                  const next = [...draft.prizes] as Draft['prizes']
                  next[i] = e.target.value
                  set('prizes', next)
                }}
                className={`${FIELD} h-[42px] min-w-0 flex-1`}
              />
            </div>
          ))}
        </div>
        <FieldError text={errors.prizes} />
      </Section>
      <Rule />
      <label className="flex items-center gap-2.5 text-sm font-bold text-ink">
        <input
          type="checkbox"
          checked={draft.showDescription}
          onChange={(e) => set('showDescription', e.target.checked)}
          className="h-5 w-5 accent-primary-600"
        />
        Show pool description
      </label>
    </>
  )
}

// ── small pieces ────────────────────────────────────────────────────────────────────────────────

/** A text box. Width is the caller's: `w-full`, or a fixed width for the hex boxes. */
const FIELD = 'h-11 rounded-control bg-mist px-3.5 text-base font-semibold text-ink outline-none focus:ring-2 focus:ring-primary-600/40'

function Section({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="t-caption text-muted">{label}</label>
      ) : (
        <h3 className="t-caption text-muted">{label}</h3>
      )}
      {children}
    </div>
  )
}

function Rule() {
  return <hr className="my-0.5 w-full border-0 border-t border-border-subtle" />
}

function FieldError({ text }: { text?: string | null }) {
  if (!text) return null
  return (
    <p role="alert" className="flex gap-2 rounded-[14px] bg-danger-500/10 px-3 py-2.5 text-xs font-semibold text-red-text">
      <span aria-hidden="true">!</span>
      <span>{text}</span>
    </p>
  )
}

function IconTile({ icon }: { icon: 'photo.on.rectangle' | 'link' }) {
  return (
    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-mist text-primary-text">
      <Icon name={icon} size={16} weight="semibold" />
    </span>
  )
}

type ColourField = { value: string | null; text: string; onText: (v: string) => void; error: string | null }

/**
 * The Colours card (Ryan, 2026-12-23): "just like on the avatar selector have two different tabs for
 * the main and accent colours and have them as swatches just like in the avatar customizer, but also
 * keep the custom hex entry for both." The avatar builder's underlined tab strip and its square
 * colour tiles (components/avatar/AvatarBuilder.tsx), a tab per colour with the one chosen shown
 * beside its name, and the hex entry under the swatches.
 */
function ColourTabs({
  main,
  accent,
  closest,
  onClosest,
}: {
  main: ColourField & { readable: boolean }
  accent: ColourField
  closest: string | null
  onClosest: (hex: string) => void
}) {
  const [tab, setTab] = useState<'main' | 'accent'>('main')
  const tabs = [
    { key: 'main', label: 'Main', value: main.value },
    { key: 'accent', label: 'Accent', value: accent.value },
  ] as const
  const f = tab === 'main' ? main : accent
  return (
    <div className="flex flex-col gap-4">
      {/* ⚠ `-mb-px` pulls the 2px underline over the strip's own rule, as on the avatar builder. */}
      <div role="tablist" aria-label="Colours" className="-mx-[18px] -mt-1 flex items-stretch border-b border-gray-200 px-[18px] dark:border-gray-400">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px flex flex-1 items-center justify-center gap-2 border-b-2 py-3 text-sm font-extrabold transition-colors ${
              tab === t.key ? 'border-primary-600 text-primary-text' : 'border-transparent sp-text-slate hover:text-ink'
            }`}
          >
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-[4px] ring-1 ring-black/10 dark:ring-white/20" style={{ background: t.value ?? 'transparent' }} />
            {t.label}
          </button>
        ))}
      </div>
      <Swatches
        options={tab === 'main' ? MAIN_SWATCHES : ACCENT_SWATCHES}
        value={f.value}
        label={tab === 'main' ? 'Main colour' : 'Accent colour'}
        onPick={f.onText}
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <span aria-hidden="true" className="h-7 w-7 rounded-[8px] border border-border-default" style={{ background: f.value ?? 'transparent' }} />
        <input
          aria-label={tab === 'main' ? 'Main colour hex' : 'Accent hex'}
          value={f.text}
          onChange={(e) => f.onText(e.target.value)}
          placeholder={tab === 'main' ? '#0F2A44' : '#E3A12B'}
          aria-invalid={!!f.error}
          className={`${FIELD} h-[38px] w-[120px] font-mono text-sm`}
        />
        {tab === 'main' && main.readable && (
          <span className="rounded-pill bg-success-500/14 px-2 py-0.5 t-detail font-bold tracking-[0.5px] text-green-text">✓ READABLE</span>
        )}
      </div>
      <FieldError text={f.error} />
      {tab === 'main' && closest && (
        <div className="flex items-center gap-2.5">
          <span className="t-body text-muted">Closest that works:</span>
          <button type="button" aria-label={`Use ${closest}`} onClick={() => onClosest(closest)} className="h-7 w-7 rounded-pill border border-border-default" style={{ background: closest }} />
          <span className="t-body text-muted font-mono">{closest}</span>
        </div>
      )}
    </div>
  )
}

/** The avatar builder's colour tiles: a square with the colour in a rounded chip, outlined and tinted when chosen. */
function Swatches({
  options,
  value,
  label,
  onPick,
}: {
  options: readonly { hex: string; name: string }[]
  value: string | null
  label: string
  onPick: (hex: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2.5">
      {options.map((o) => (
        <button
          key={o.hex}
          type="button"
          role="radio"
          aria-checked={value === o.hex}
          aria-label={o.name}
          title={o.name}
          onClick={() => onPick(o.hex)}
          // ⚠ Not `rounded-control` (18px) as on the avatar builder's 72px tiles: at this card's
          // ~50px a 18px corner turns the tile into a circle. The same proportion, a quarter.
          className={`grid aspect-square place-items-center rounded-[25%] border-2 transition ${
            value === o.hex
              ? 'border-primary-600 bg-primary-100'
              : 'border-gray-200 bg-surface hover:border-gray-300 dark:border-gray-400 dark:hover:border-gray-500'
          }`}
        >
          <span className="block h-[58%] w-[58%] rounded-[28%] ring-1 ring-black/5" style={{ background: o.hex }} />
        </button>
      ))}
    </div>
  )
}

function Confirm({
  title,
  text,
  primary,
  secondary,
}: {
  title: string
  text: string
  primary: { label: string; onClick: () => void; danger?: boolean; loading?: boolean }
  secondary: { label: string; onClick: () => void }
}) {
  return (
    <div className="flex flex-col gap-3 p-[22px]">
      <h3 className="text-lg font-black text-ink">{title}</h3>
      <p className="t-body text-muted">{text}</p>
      <div className="mt-1 flex flex-col gap-2">
        <Button type="button" variant={primary.danger ? 'danger' : 'primary'} fullWidth onClick={primary.onClick} loading={primary.loading}>
          {primary.label}
        </Button>
        <Button type="button" variant="secondary" fullWidth onClick={secondary.onClick}>
          {secondary.label}
        </Button>
      </div>
    </div>
  )
}
