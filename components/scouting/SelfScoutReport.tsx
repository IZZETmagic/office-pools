// =============================================================
// YOUR SCOUTING REPORT — the website's copy of the app's
// =============================================================
// Profile hub step 3 (2026-12-19). The app draws this with `SelfScoutReport` in
// mobile/components/scouting/Dossier.tsx and the scout kit (mobile/components/scouting/kit/). The
// app cannot share components with the website, so these are their web twins: the same three
// cards (Club bias, Against reality, Tendencies), the same empty state, the same footnote, and the
// same words — lib/__tests__/selfScoutCopy.guard.test.ts fails if a sentence here is not the app's.
// The data is one read for both (lib/scouting/selfScout.ts).
//
// ⚠ TONES, NOT COLOURS, as in the app's kit (kit/tone.ts): the subject is primary, "reality" and a
// finding are gold, a loss is red, a caveat amber. Text takes each colour's `-text` shade, which
// is what keeps gold readable on a light page; fills and marks take the colour itself.
// =============================================================

import type { ClubLean, Rate } from '@/lib/scouting/opponent'
import type { SelfScoutDossier } from '@/lib/scouting/selfScout'

/** What a card is counted over. Shown on the card, never inferred by the reader. */
const LIFETIME = 'All time'

/** A tint of a colour variable at the kit's strength (kit/tone.ts TINT 0.14; caveat 0.10). */
const tint = (v: string, pct = 14) => `color-mix(in srgb, var(${v}) ${pct}%, transparent)`

// ---------------------------------------------------------------- the kit

function ScoutCard({ title, scope, children }: { title: string; scope?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card bg-surface border border-border-subtle overflow-hidden">
      <div className="flex items-baseline justify-between gap-2.5 px-4 pt-3.5 pb-2.5">
        <h2 className="text-16 font-bold text-ink">{title}</h2>
        {scope ? (
          <span className="rounded-inset bg-mist px-1.5 py-0.5 text-11 font-semibold tracking-[0.04em] text-muted">
            {scope.toUpperCase()}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function ScoutCardBody({ gap = 'gap-3', children }: { gap?: string; children: React.ReactNode }) {
  return <div className={`flex flex-col ${gap} px-4 pb-4`}>{children}</div>
}

/** The thin-sample warning. ⚠ It sits ABOVE the numbers: a reader who stops at the first figure should know. */
function Caveat({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-chip px-3 py-2 text-12 font-medium leading-snug" style={{ background: tint('--sp-amber', 10), color: 'var(--sp-amber-text)' }}>
      {children}
    </p>
  )
}

function Crest({ url }: { url: string | null }) {
  if (!url) return <span className="w-6 h-6 shrink-0" aria-hidden />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" width={24} height={24} className="w-6 h-6 shrink-0 object-contain" />
}

/** One club the member leans on or against: label, crest + name, the count, and what it means. */
function Lean({
  label,
  club,
  count,
  detail,
  tone = 'neutral',
}: {
  label: string
  club: { name: string; crestUrl: string | null }
  count: { value: number; of: number }
  detail: string
  tone?: 'neutral' | 'loss'
}) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-chip p-3 ${tone === 'loss' ? '' : 'bg-mist'}`}
      style={tone === 'loss' ? { background: tint('--sp-red') } : undefined}
    >
      <p className="text-11 font-semibold tracking-[0.08em] text-muted">{label.toUpperCase()}</p>
      <div className="flex items-center gap-2.5">
        <Crest url={club.crestUrl} />
        <span className="flex-1 min-w-0 truncate text-16 font-bold text-ink">{club.name}</span>
        <span
          className={`font-mono text-13 font-bold ${tone === 'loss' ? '' : 'text-muted'}`}
          style={tone === 'loss' ? { color: 'var(--sp-red-text)' } : undefined}
        >
          {count.value} of {count.of}
        </span>
      </div>
      <p className="text-12 font-medium text-muted">{detail}</p>
    </div>
  )
}

/**
 * Theirs against what actually happened, on one track: the fill is the member, the gold mark is
 * reality. ⚠ The mark sits ON TOP of the fill, so it stays visible when the two are close — which
 * is exactly when the row matters most. ⚠ Neither line renders without both halves.
 */
function Comparison({
  label,
  theirs,
  reality,
  max,
  format,
  who,
  realityLabel,
  first,
}: {
  label: string
  theirs: number | null
  reality: number | null
  max: number
  format: (v: number) => string
  who: string
  realityLabel: (v: number) => string
  first?: boolean
}) {
  if (theirs == null || reality == null) return null
  if (!Number.isFinite(theirs) || !Number.isFinite(reality)) return null
  const share = (v: number) => Math.max(0, Math.min(1, v / max))

  return (
    <div className={`py-3 ${first ? '' : 'border-t border-border-subtle'}`}>
      <div className="flex items-baseline gap-2 mb-2.5">
        <span className="flex-1 text-14 font-medium text-ink">{label}</span>
        <span className="font-mono text-16 font-bold" style={{ color: 'var(--sp-primary-text)' }}>
          {format(theirs)}
        </span>
      </div>
      <div className="relative h-1.5 rounded-pill" style={{ background: tint('--sp-slate', 18) }}>
        <div className="absolute inset-y-0 left-0 rounded-pill" style={{ width: `${share(theirs) * 100}%`, background: 'var(--sp-primary)' }} />
        <div
          className="absolute -top-1 h-3.5 w-[3px] -ml-[1.5px] rounded-pill"
          style={{ left: `${share(reality) * 100}%`, background: 'var(--sp-accent)' }}
          aria-hidden
        />
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-2">
        <span className="min-w-0 truncate text-12 font-medium text-muted">
          {who} {format(theirs)}
        </span>
        {/* ⚠ The same gold as the mark: it is what ties the sentence to the line on the track. */}
        <span className="shrink-0 text-right text-12 font-bold" style={{ color: 'var(--sp-gold-text)' }}>
          {realityLabel(reality)}
        </span>
      </div>
    </div>
  )
}

function ScoutRow({ label, value, note, finding, muted }: { label: string; value: string; note?: string; finding?: boolean; muted?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 py-2.5 border-t border-border-subtle">
      <span className="flex-1 text-14 font-medium text-ink">{label}</span>
      <span
        className={`font-mono text-16 font-bold ${finding ? '' : muted ? 'text-muted' : 'text-ink'}`}
        style={finding ? { color: 'var(--sp-gold-text)' } : undefined}
      >
        {value}
      </span>
      {note ? <span className="text-12 font-medium text-muted">{note}</span> : null}
    </div>
  )
}

type StatTile = { value: string; label: string; tone?: 'finding' | 'loss' }

function StatTiles({ tiles }: { tiles: StatTile[] }) {
  return (
    <div className="flex gap-2">
      {tiles.map((t) => (
        <div key={t.label} className="flex-1 min-w-0 flex flex-col gap-1 rounded-chip bg-mist px-2.5 py-3">
          <span
            className={`font-mono text-18 font-bold ${t.tone ? '' : 'text-ink'}`}
            style={t.tone === 'finding' ? { color: 'var(--sp-gold-text)' } : t.tone === 'loss' ? { color: 'var(--sp-red-text)' } : undefined}
          >
            {t.value}
          </span>
          <span className="text-12 font-medium text-muted">{t.label}</span>
        </div>
      ))}
    </div>
  )
}

function ScoutFootnote({ lines }: { lines: (string | null | undefined)[] }) {
  const shown = lines.filter((l): l is string => !!l && l.trim().length > 0)
  if (shown.length === 0) return null
  return (
    <div className="flex flex-col gap-0.5">
      {shown.map((line) => (
        <p key={line} className="text-12 font-medium text-muted">
          {line}
        </p>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- the cards (the app's, word for word)

/** "At home 9 of 9 · away 3 of 7" — the split is the finding, not the total. */
function venueSplit(l: ClubLean): string {
  return `At home ${fraction(l.backedHome)} · away ${fraction(l.backedAway)}`
}

function fraction(r: Rate): string {
  return `${r.count} of ${r.of}`
}

function ClubBiasCard({ dossier }: { dossier: SelfScoutDossier }) {
  const { mostBacked, blindSpot, mostOpposed, lifetime } = dossier
  if (!mostBacked && !blindSpot && !mostOpposed) return null

  return (
    <ScoutCard title="Club bias" scope={LIFETIME}>
      <ScoutCardBody gap="gap-2.5">
        {lifetime.thin ? (
          <Caveat>
            {lifetime.picks} pick{lifetime.picks === 1 ? '' : 's'} across all your pools — read it lightly.
          </Caveat>
        ) : null}
        {mostBacked ? (
          <Lean
            label="You back most often"
            club={mostBacked.club}
            count={{ value: mostBacked.backed, of: mostBacked.seen }}
            detail={venueSplit(mostBacked)}
          />
        ) : null}
        {/* ⚠ PHRASED AS A PROBLEM WITH THE CLUB, NOT WITH THE PERSON: this is the card that gets shared. */}
        {blindSpot ? (
          <Lean
            label="Blind spot"
            club={blindSpot.club}
            tone="loss"
            count={{ value: blindSpot.backedRight, of: blindSpot.backedPlayed }}
            detail={`Backed ${blindSpot.backedPlayed} times. Right ${blindSpot.backedRight}.`}
          />
        ) : null}
        {mostOpposed ? (
          <Lean
            label="You pick against"
            club={mostOpposed.club}
            count={{ value: mostOpposed.opposed, of: mostOpposed.seen }}
            detail="times they were picked to lose"
          />
        ) : null}
      </ScoutCardBody>
    </ScoutCard>
  )
}

/** Goals per game have no natural 100%: five is the top of the realistic range (the app's scale). */
const GOALS_SCALE = 5

function FingerprintCard({ dossier }: { dossier: SelfScoutDossier }) {
  const { fingerprint: f, baseline: b, lifetime } = dossier
  const who = 'you predict'
  // ⚠⚠ "THE LEAGUE" IS A LIE ONCE THE SCOPE SPANS COMPETITIONS: the sentence widens with the sample.
  const realm = lifetime.competitions > 1 ? 'your leagues' : 'the league'

  return (
    <ScoutCard title="Against reality" scope={LIFETIME}>
      <ScoutCardBody gap="gap-0">
        <div>
          <Comparison
            first
            label="Goals per prediction"
            theirs={f.goalsPerPrediction}
            reality={b.goalsPerGame}
            max={GOALS_SCALE}
            format={(v) => `${v}`}
            who={who}
            realityLabel={(v) => `${realm} average${realm === 'the league' ? 's' : ''} ${v}`}
          />
          <Comparison
            label="Predicts a draw"
            theirs={f.theirDrawRate.pct}
            reality={b.drawRate.pct}
            max={100}
            format={(v) => `${v}%`}
            who={who}
            realityLabel={(v) => `${v}% of games end level`}
          />
          <Comparison
            label="Predicts a home win"
            theirs={f.theirHomeWinRate.pct}
            reality={b.homeWinRate.pct}
            max={100}
            format={(v) => `${v}%`}
            who={who}
            realityLabel={(v) => `${v}% actually are`}
          />
          {f.signature ? (
            <ScoutRow
              label="Signature scoreline"
              value={f.signature.score}
              note={f.signature.share.pct == null ? fraction(f.signature.share) : `${f.signature.share.pct}% of picks`}
              finding
            />
          ) : null}
          {/* ⚠ A stated absence is a finding — but only where a scoreline could have been entered. */}
          {f.hasScorelines && !f.hasPredictedNil ? <ScoutRow label="Has ever predicted 0–0" value="Never" muted /> : null}
        </div>
      </ScoutCardBody>
    </ScoutCard>
  )
}

/** The contrarian index — only where it exists. Missed picks are a pool fact and never reach here. */
function TendenciesCard({ dossier }: { dossier: SelfScoutDossier }) {
  const { contrarian } = dossier
  if (!contrarian) return null
  const tiles: StatTile[] = [
    { value: contrarian.against.pct == null ? fraction(contrarian.against) : `${contrarian.against.pct}%`, label: 'against crowd' },
    // ⚠ THE FINDING OF THIS CARD: going against the crowd AND being right.
    { value: contrarian.andRight.pct == null ? fraction(contrarian.andRight) : `${contrarian.andRight.pct}%`, label: 'and right', tone: 'finding' },
  ]
  return (
    <ScoutCard title="Tendencies">
      <ScoutCardBody>
        <StatTiles tiles={tiles} />
      </ScoutCardBody>
    </ScoutCard>
  )
}

export function SelfScoutReport({ dossier }: { dossier: SelfScoutDossier }) {
  const empty =
    dossier.mostBacked == null &&
    dossier.mostOpposed == null &&
    dossier.blindSpot == null &&
    dossier.fingerprint.signature == null &&
    dossier.contrarian == null
  const { lifetime } = dossier
  const hasClubBias = !!(dossier.mostBacked || dossier.blindSpot || dossier.mostOpposed)

  return (
    <div className="flex flex-col gap-4">
      {empty ? (
        <ScoutCard title="No book on you yet">
          <ScoutCardBody>
            <p className="text-14 font-medium text-muted">
              {lifetime.picks === 0
                ? 'None of your league picks have been revealed yet. This fills in as each matchweek locks.'
                : `${lifetime.picks} revealed pick${lifetime.picks === 1 ? '' : 's'} so far — not enough to call a habit. ` +
                  'The report fills in as the season goes.'}
            </p>
          </ScoutCardBody>
        </ScoutCard>
      ) : (
        // A phone stacks the cards in the app's order. Desktop: Against reality down the right,
        // spanning both rows, with Club bias and Tendencies stacked on the left — a plain two-column
        // grid left a hole under Club bias the height of the taller card beside it.
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          {hasClubBias ? (
            <div className="md:col-start-1">
              <ClubBiasCard dossier={dossier} />
            </div>
          ) : null}
          <div className="md:col-start-2 md:row-start-1 md:row-span-2">
            <FingerprintCard dossier={dossier} />
          </div>
          {dossier.contrarian ? (
            <div className="md:col-start-1">
              <TendenciesCard dossier={dossier} />
            </div>
          ) : null}
        </div>
      )}

      <ScoutFootnote
        lines={[
          `${lifetime.picks} pick${lifetime.picks === 1 ? '' : 's'} across ${lifetime.pools} league pool${lifetime.pools === 1 ? '' : 's'}` +
            (lifetime.droppedConflicts > 0
              ? ` · ${lifetime.droppedConflicts} fixture${lifetime.droppedConflicts === 1 ? '' : 's'} picked two ways and not counted`
              : ''),
          'League picks only. World Cup pools are not counted.',
          'Picks appear here once their matchweek locks. The open week is never shown.',
        ]}
      />
    </div>
  )
}
