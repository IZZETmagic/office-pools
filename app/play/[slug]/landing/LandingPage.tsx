import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { BrandMark } from '@/components/pools/cardParts'
import { landingLook, type LandingBoard, type LandingProgress, type LandingShell, type LandingView } from '@/lib/pools/landingView'
import { DESIGN_EDGE, designLook, designNeedsEdge } from '@/lib/pools/design'
import { Countdown } from './Countdown'
import { GameSection } from './sections'
import { ReportPage } from './ReportPage'

// =============================================================
// A pool's landing page (Customize Design step 7)
// =============================================================
// The shared frame — nav, hero, next match, the game's own section, the season so far, how it
// works, prizes, the join card — drawn from a `LandingView` (lib/pools/landingView.ts). Mockups: the
// landing canvas, "First examples" and "By pool type". `light-scope`: this page renders light in
// either theme; its colours are the pool's own, chosen against white.
//
// ⚠ EVERY COLOUR OF THE POOL'S COMES FROM `look(shell)` (light designs, step 4, 2026-12-23): white
// words and the accent on a design that carries white, exactly as before; dark words on a light one,
// and its words — not its pale main colour — wherever the colour is drawn on the white page.
// =============================================================

export function LandingPage({ view }: { view: LandingView }) {
  const { shell } = view
  return (
    <div className="light-scope min-h-screen bg-snow">
      <Nav shell={shell} />
      <Hero shell={shell} />
      {shell.next ? <NextUp shell={shell} /> : null}
      <GameSection view={view} />
      {shell.progress ? <Progress shell={shell} progress={shell.progress} /> : null}
      <How shell={shell} />
      {shell.prizes ? <Prizes shell={shell} prizes={shell.prizes} /> : null}
      <Join shell={shell} />
      <footer className="border-t border-border-subtle px-4 py-6 text-center text-sm text-muted">
        Powered by <b>SportPool</b> · <ReportPage slug={shell.slug} />
      </footer>
    </div>
  )
}

// ── Shared parts ───────────────────────────────────────────────────────────────────────────

/** The design's colours on its own colour and on the white page (`landingLook`). */
export function look(shell: LandingShell) {
  return landingLook(shell.main, shell.accent)
}

function brandOf(shell: LandingShell) {
  return { name: shell.title, color: shell.main, accent: shell.accent, logoUrl: shell.logoUrl, emoji: shell.emoji }
}

/** The pool's mark on its own colour (for light surfaces). */
function SmallMark({ shell, size }: { shell: LandingShell; size: number }) {
  if (shell.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- the pool's own uploaded logo
    return <img src={shell.logoUrl} alt="" className="shrink-0 rounded-chip object-cover" style={{ width: size, height: size }} />
  }
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-chip"
      style={{
        width: size,
        height: size,
        background: shell.main,
        // A white design's tile on the white nav gets the cards' hairline.
        boxShadow: designNeedsEdge(designLook(shell.main, shell.accent), '#FFFFFF') ? `inset 0 0 0 1px ${DESIGN_EDGE}` : undefined,
      }}
    >
      <BrandMark brand={brandOf(shell)} size={Math.round(size * 0.62)} pad={2} fallback={shell.title} league={shell.league} />
    </span>
  )
}

export function SectionHead({ title, lead }: { title: string; lead?: string | null }) {
  return (
    <>
      <h2 className="text-center text-2xl font-black text-ink sm:text-3xl">{title}</h2>
      {lead ? <p className="mx-auto mt-1.5 max-w-xl text-center text-base text-muted">{lead}</p> : null}
    </>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-card border border-border-subtle bg-surface shadow-card ${className}`}>{children}</div>
}

const MEDAL = ['text-accent-400', 'text-muted', 'text-bronze']

function Rank({ i, move }: { i: number; move: number }) {
  return (
    <span className="inline-flex min-w-[34px] items-center gap-1">
      {i < 3 ? (
        <span role="img" aria-label={['1st', '2nd', '3rd'][i]} className={MEDAL[i]}>
          <Icon name="medal.fill" size={16} />
        </span>
      ) : (
        <span className="t-num text-sm text-muted">{i + 1}</span>
      )}
      {move ? (
        <span className={`inline-flex items-center gap-px t-num t-detail ${move > 0 ? 'text-success-500' : 'text-danger-500'}`}>
          <Icon name={move > 0 ? 'arrow.up' : 'arrow.down'} size={9} weight="bold" />
          {Math.abs(move)}
        </span>
      ) : null}
    </span>
  )
}

/** A standings table: rank (medals, movement), player, form or W-T-L, points; a foot with the TV link. */
export function Board({ shell, board, showTvLink = true }: { shell: LandingShell; board: LandingBoard; showTvLink?: boolean }) {
  const hasForm = board.rows.some((r) => r.form?.length)
  const hasRecord = board.rows.some((r) => r.record)
  return (
    <Card>
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-snow/60">
            <th scope="col" className="w-14 px-2 py-3 text-left t-caption text-muted sm:px-3.5">#</th>
            <th scope="col" className="px-2 py-3 text-left t-caption text-muted sm:px-3.5">Player</th>
            {hasForm ? <th scope="col" className="hidden px-3.5 py-3 text-center t-caption text-muted sm:table-cell">Form</th> : null}
            {hasRecord ? <th scope="col" className="px-2 py-3 text-center t-caption text-muted sm:px-3.5">W-T-L</th> : null}
            <th scope="col" className="px-2 py-3 text-right t-caption text-muted sm:px-3.5">Points</th>
          </tr>
        </thead>
        <tbody>
          {board.rows.map((r, i) => (
            <tr key={`${r.name}-${i}`} className="border-t border-border-subtle">
              <td className="whitespace-nowrap px-2 py-2.5 sm:px-3.5">
                <Rank i={i} move={r.move} />
              </td>
              <td className="break-words px-2 py-2.5 text-sm font-bold text-ink sm:px-3.5">{r.name}</td>
              {hasForm ? (
                <td className="hidden px-3.5 py-2.5 text-center sm:table-cell">
                  <span className="inline-flex gap-1">
                    {(r.form ?? []).map((f, k) => (
                      <span key={k} title={f === 'right' ? 'Right result' : 'Miss'} className={`h-[9px] w-[9px] rounded-pill ${f === 'right' ? 'bg-primary-500' : 'bg-danger-400'}`} />
                    ))}
                  </span>
                </td>
              ) : null}
              {hasRecord ? <td className="whitespace-nowrap px-2 py-2.5 text-center t-num text-sm text-muted sm:px-3.5">{r.record}</td> : null}
              <td className="whitespace-nowrap px-2 py-2.5 text-right t-num text-sm text-ink sm:px-3.5">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between gap-2 border-t border-border-subtle bg-snow px-4 py-3.5">
        <span className="text-sm text-muted">{board.foot}</span>
        {showTvLink ? (
          <Link href={`/tv/${shell.slug}`} className="whitespace-nowrap text-sm font-extrabold" style={{ color: look(shell).onPage }}>
            <span className="sm:hidden">TV board →</span>
            <span className="hidden sm:inline">Full TV leaderboard →</span>
          </Link>
        ) : null}
      </div>
    </Card>
  )
}

export function Band({ children, tinted = false, id }: { children: ReactNode; tinted?: boolean; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-16 px-4 py-9 sm:px-6 sm:py-14 ${tinted ? 'bg-snow' : 'bg-surface'}`}>
      {children}
    </section>
  )
}

// ── Nav ────────────────────────────────────────────────────────────────────────────────────

function Nav({ shell }: { shell: LandingShell }) {
  return (
    <nav aria-label={shell.title} className="sticky top-0 z-50 border-b border-border-subtle bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <SmallMark shell={shell} size={30} />
          <span className="truncate text-base font-extrabold text-ink sm:text-lg">{shell.title}</span>
        </div>
        <div className="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          {shell.nav.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-ink">
              {l.label}
            </a>
          ))}
        </div>
        <Link
          href={shell.navCta.href}
          className="inline-flex h-9 shrink-0 items-center rounded-control px-3 text-sm font-extrabold sm:h-[38px] sm:px-4"
          style={{ background: shell.button, color: shell.onButton }}
        >
          {shell.navCta.label}
        </Link>
      </div>
    </nav>
  )
}

// ── Hero ───────────────────────────────────────────────────────────────────────────────────

function Hero({ shell }: { shell: LandingShell }) {
  const L = look(shell)
  return (
    <section className="relative overflow-hidden" style={{ background: L.gradient, color: L.text }}>
      <span aria-hidden="true" className="absolute -left-24 -top-24 h-[300px] w-[300px] rounded-pill bg-white/[0.03]" />
      <span aria-hidden="true" className="absolute -right-16 top-[40%] h-[220px] w-[220px] rounded-pill bg-white/[0.03]" />
      <div className="relative mx-auto max-w-6xl px-4 pb-11 pt-10 text-center sm:px-6 sm:pb-[68px] sm:pt-16">
        <p className="mb-5 inline-flex items-center gap-2 rounded-pill px-3.5 py-1.5 text-xs font-bold sm:text-sm" style={{ background: L.pill, color: L.pillText }}>
          {shell.live ? <span className="h-2 w-2 rounded-pill" style={{ background: L.highlight, boxShadow: `0 0 0 3px ${L.highlight}33` }} /> : null}
          {shell.badge}
        </p>
        <div className="mb-5 flex justify-center">
          {shell.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the pool's own uploaded logo
            <img src={shell.logoUrl} alt="" className="h-[88px] w-[88px] rounded-card object-cover shadow-lg sm:h-[104px] sm:w-[104px]" />
          ) : (
            <BrandMark brand={brandOf(shell)} size={68} pad={12} fallback={shell.title} league={shell.league} />
          )}
        </div>
        <h1 className="mb-3.5 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
          {shell.heading[0]}
          <br />
          <span style={{ color: L.highlight }}>{shell.heading[1]}</span>
        </h1>
        {shell.note ? (
          <p className="mx-auto mb-2.5 max-w-xl text-sm sm:text-base" style={{ color: L.t85 }}>
            <span className="font-extrabold">From the admin:</span> “{shell.note}”
          </p>
        ) : null}
        <p className="mx-auto mb-6 max-w-xl text-base leading-normal" style={{ color: L.t70 }}>{shell.sub}</p>
        <div className="mx-auto flex max-w-xs flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
          <Link
            href={shell.primary.href}
            className="inline-flex h-[54px] items-center justify-center rounded-[18px] px-7 text-lg font-extrabold"
            style={{ background: L.heroButton, color: L.onHeroButton }}
          >
            {shell.primary.label}
          </Link>
          {shell.secondary ? (
            <a
              href={shell.secondary.href}
              className="inline-flex h-[54px] items-center justify-center rounded-[18px] border px-6 text-base font-bold"
              style={{ borderColor: L.outline, color: L.t85 }}
            >
              {shell.secondary.label}
            </a>
          ) : null}
        </div>
        <p className="mt-4 text-sm" style={{ color: L.t60 }}>{shell.meta.join(' · ')}</p>
      </div>
    </section>
  )
}

// ── Next up ────────────────────────────────────────────────────────────────────────────────

function Crest({ side }: { side: { name: string; crest: string | null } }) {
  return side.crest ? (
    // eslint-disable-next-line @next/next/no-img-element -- a club crest or flag from the fixtures feed
    <img src={side.crest} alt="" className="h-[30px] w-[30px] shrink-0 object-contain" />
  ) : (
    <Icon name="sportscourt" size={18} className="shrink-0 text-muted" />
  )
}

function NextUp({ shell }: { shell: LandingShell }) {
  const n = shell.next!
  return (
    <section className="px-4 py-7 sm:px-6 sm:py-10">
      <Card className="mx-auto max-w-[720px]">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5" style={{ background: `${shell.accent}26` }}>
          <span className="whitespace-nowrap t-caption" style={{ color: look(shell).onPage }}>
            {n.live ? 'Live now' : (
              <>
                <span className="sm:hidden">Next up · {n.stageShort}</span>
                <span className="hidden sm:inline">Next up · {n.stage}</span>
              </>
            )}
          </span>
          <span className="whitespace-nowrap text-xs font-semibold text-muted">
            <span className="sm:hidden">{n.playedShort}</span>
            <span className="hidden sm:inline">{n.played}</span>
          </span>
        </div>
        <div className="flex items-center gap-3 px-4 pb-2 pt-5">
          <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <span className="truncate text-right text-base font-extrabold text-ink sm:text-lg">{n.home.name}</span>
            <Crest side={n.home} />
          </span>
          <span className="shrink-0 t-num text-xl text-ink">{n.score ? `${n.score[0]} - ${n.score[1]}` : 'v'}</span>
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Crest side={n.away} />
            <span className="truncate text-base font-extrabold text-ink sm:text-lg">{n.away.name}</span>
          </span>
        </div>
        <div className="flex flex-col items-center gap-2.5 px-4 pb-5 pt-2">
          {n.live ? (
            <span className="text-sm font-bold text-danger-500">In play</span>
          ) : (
            <>
              <span className="t-caption text-muted">Kicks off in</span>
              <Countdown kickoff={n.kickoff} accent={shell.accent} main={look(shell).onPage} />
            </>
          )}
        </div>
      </Card>
    </section>
  )
}

// ── The season so far / the road through the rounds ────────────────────────────────────────

function Progress({ shell, progress }: { shell: LandingShell; progress: LandingProgress }) {
  if (progress.kind === 'stages') {
    return (
      <Band tinted>
        <SectionHead title={progress.title} lead={progress.caption} />
        <div className="mx-auto mb-7 mt-8 flex max-w-2xl items-center">
          {progress.stages.map((st, i) => {
            const done = st.status === 'done'
            const current = st.status === 'current'
            return (
              <Fragment key={st.key}>
                {i > 0 ? <span className="h-[3px] flex-1 rounded-pill" style={{ background: st.status === 'upcoming' ? 'var(--color-mist)' : shell.accent }} /> : null}
                <span
                  className="relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-pill"
                  style={{ background: done ? shell.accent : 'var(--surface)', border: `2px solid ${done || current ? shell.accent : 'var(--color-silver)'}` }}
                >
                  {done ? (
                    <span style={{ color: shell.onAccent }}>
                      <Icon name="checkmark" size={16} weight="bold" />
                    </span>
                  ) : (
                    <span className="h-2 w-2 rounded-pill" style={{ background: current ? shell.accent : 'var(--color-silver)' }} />
                  )}
                  <span
                    className="absolute left-1/2 top-[42px] -translate-x-1/2 whitespace-nowrap text-xs font-bold"
                    style={{ color: done || current ? look(shell).onPage : 'var(--color-muted)' }}
                  >
                    {st.label}
                  </span>
                </span>
              </Fragment>
            )
          })}
        </div>
      </Band>
    )
  }
  const weeks = Array.from({ length: progress.total }, (_, i) => i + 1)
  const began = progress.startedAt > 1
  return (
    <Band tinted>
      <SectionHead title="The season so far" lead={progress.caption} />
      <div className="mx-auto mt-6 max-w-[720px]">
        <div className="flex items-center gap-0.5 sm:gap-1">
          {weeks.map((w) => (
            <span
              key={w}
              className={`flex-1 rounded-[3px] ${w === progress.current ? 'h-[18px]' : 'h-3'}`}
              style={{
                background:
                  w === progress.current
                    ? look(shell).onPage
                    : w < progress.current
                      ? w >= progress.startedAt
                        ? shell.button
                        : `${shell.button}66`
                      : 'var(--color-mist)',
              }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs font-bold text-muted">
          <span>MW 1</span>
          <span style={{ color: look(shell).onPage }}>MW {progress.current} · now</span>
          <span>MW {progress.total}</span>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: shell.button }} />
            Played{began ? ' in this pool' : ''}
          </span>
          {began ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: `${shell.button}66` }} />
              Before this pool began
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: look(shell).onPage }} />
            This matchweek
          </span>
        </div>
      </div>
    </Band>
  )
}

// ── How it works ───────────────────────────────────────────────────────────────────────────

const HOW_ICONS = ['person.badge.plus', 'target', 'chart.line.uptrend.xyaxis']

function How({ shell }: { shell: LandingShell }) {
  if (!shell.how.length) return null
  const L = look(shell)
  return (
    <Band id="how-it-works">
      <SectionHead title="How it works" lead="Three steps to start playing" />
      <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-7 sm:grid-cols-3 sm:gap-8">
        {shell.how.map((s, i) => (
          <div key={s.title} className="flex flex-col items-center gap-2 text-center">
            <span className="relative grid h-16 w-16 place-items-center rounded-[20px]" style={{ background: `${shell.button}33`, color: L.onPage }}>
              <Icon name={HOW_ICONS[i] ?? 'target'} size={28} />
              <span className="absolute -left-2 -top-2 grid h-[26px] w-[26px] place-items-center rounded-pill text-sm font-extrabold" style={{ background: L.onPage, color: L.onPageFill }}>
                {i + 1}
              </span>
            </span>
            <h3 className="mt-1.5 text-lg font-extrabold text-ink">{s.title}</h3>
            <p className="max-w-[280px] text-sm leading-normal text-muted">{s.text}</p>
          </div>
        ))}
      </div>
    </Band>
  )
}

// ── Prizes ─────────────────────────────────────────────────────────────────────────────────

// Written out so Tailwind sees each class.
const PRIZE_COLS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }

const PRIZE_TIERS = [
  { border: 'border-accent-400/40', well: 'bg-accent-400/15', glyph: 'text-accent-400', icon: 'trophy.fill' },
  { border: 'border-border-default', well: 'bg-mist', glyph: 'text-muted', icon: 'medal.fill' },
  { border: 'border-bronze/40', well: 'bg-bronze/15', glyph: 'text-bronze', icon: 'medal.fill' },
]

function Prizes({ shell, prizes }: { shell: LandingShell; prizes: { place: string; prize: string }[] }) {
  return (
    <Band id="prizes">
      <SectionHead title="Prizes" lead={`Compete for prizes from ${shell.title}`} />
      <div className={`mx-auto mt-7 grid max-w-[720px] grid-cols-1 gap-4 ${PRIZE_COLS[prizes.length] ?? ''}`}>
        {prizes.map((p) => {
          const tier = PRIZE_TIERS[['1st place', '2nd place', '3rd place'].indexOf(p.place)] ?? PRIZE_TIERS[2]
          return (
            <div key={p.place} className={`rounded-card border bg-surface p-5 text-center shadow-card ${tier.border}`}>
              <span className={`mb-2.5 inline-grid h-[52px] w-[52px] place-items-center rounded-pill ${tier.well}`}>
                <Icon name={tier.icon} size={24} weight="semibold" className={tier.glyph} />
              </span>
              <p className="mb-1.5 t-caption text-muted">{p.place}</p>
              <p className="text-lg font-extrabold text-ink">{p.prize}</p>
            </div>
          )
        })}
      </div>
    </Band>
  )
}

// ── Join ───────────────────────────────────────────────────────────────────────────────────

function Join({ shell }: { shell: LandingShell }) {
  const j = shell.join
  const L = look(shell)
  return (
    <Band tinted id="join">
      <Card className="mx-auto max-w-[480px] shadow-md">
        <div className="px-5 py-7 text-center" style={{ background: L.gradient, color: L.text }}>
          <div className="mb-3 flex justify-center">
            {shell.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the pool's own uploaded logo
              <img src={shell.logoUrl} alt="" className="h-14 w-14 rounded-control object-cover" />
            ) : (
              <BrandMark brand={brandOf(shell)} size={40} pad={8} fallback={shell.title} league={shell.league} />
            )}
          </div>
          <h3 className="text-xl font-extrabold">{j.title}</h3>
          <p className="mt-1 text-sm" style={{ color: L.t75 }}>{j.sub}</p>
        </div>
        <div className="flex flex-col gap-4 px-5 pb-5 pt-5">
          <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
            <span>{shell.meta[0]}</span>
            <span aria-hidden="true">·</span>
            <span>{j.mode}</span>
            <span className="rounded-pill px-2.5 py-0.5 text-xs font-extrabold" style={{ background: `${shell.button}33`, color: L.onPage }}>
              {j.pill}
            </span>
          </div>
          <Link
            href={j.button.href}
            className="inline-flex h-[52px] w-full items-center justify-center rounded-[18px] text-base font-extrabold"
            style={{ background: shell.button, color: shell.onButton }}
          >
            {j.button.label}
          </Link>
        </div>
      </Card>
    </Band>
  )
}
