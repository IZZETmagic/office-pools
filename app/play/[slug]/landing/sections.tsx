import type { LandingShell, LandingView } from '@/lib/pools/landingView'
import { Band, Board, Card, SectionHead, look } from './LandingPage'

// =============================================================
// One section per game — each leads with that game's own story
// =============================================================
// Mockups: the landing canvas, "By pool type" (Ryan, 2026-12-20: "showdowns is different than just
// showing the standing table").
//   World Cup          the standings (the road through the rounds is the frame's progress band)
//   Pick'em            the call of the week, then the standings with form
//   Showdown           the fight card, last week's results, the ladder
//   Last Man Standing  who's still standing and who's out — never a rank — then rounds won
//   Table              the pool's standings beside the real table; predicted tables never shown
// =============================================================

export function GameSection({ view }: { view: LandingView }) {
  const { shell, section } = view
  switch (section.kind) {
    case 'world_cup':
      return (
        <Band id="standings">
          <SectionHead title={section.board.title} lead={section.board.lead} />
          <div className="mx-auto mt-7 max-w-[720px]">{section.board.rows.length ? <Board shell={shell} board={section.board} /> : <Empty />}</div>
        </Band>
      )
    case 'pickem':
      return (
        <>
          {section.calls ? <Calls shell={shell} calls={section.calls} /> : null}
          <Band id="standings" tinted={!!section.calls}>
            <SectionHead title={section.board.title} lead={section.board.lead} />
            <div className="mx-auto mt-7 max-w-[720px]">
              {section.board.rows.length ? <Board shell={shell} board={section.board} /> : <Empty />}
              {section.board.rows.some((r) => r.form?.length) ? (
                <p className="mt-3 hidden justify-center gap-3.5 text-xs text-muted sm:flex">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-[9px] w-[9px] rounded-pill bg-primary-500" />
                    Right result
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-[9px] w-[9px] rounded-pill bg-danger-400" />
                    Miss
                  </span>
                  <span>· last five matches</span>
                </p>
              ) : null}
            </div>
          </Band>
        </>
      )
    case 'showdown':
      return (
        <>
          {section.fightCard ? <FightCard shell={shell} card={section.fightCard} /> : null}
          {section.results ? <Results shell={shell} results={section.results} /> : null}
          <Band id="standings" tinted>
            <SectionHead title={section.ladder.title} lead={section.ladder.lead} />
            <div className="mx-auto mt-7 max-w-[720px]">{section.ladder.rows.length ? <Board shell={shell} board={section.ladder} /> : <Empty />}</div>
          </Band>
        </>
      )
    case 'last_man_standing':
      return (
        <>
          {section.round ? (
            <Band id="standings">
              <SectionHead title={section.round.title} lead="No rank here: you’re in or you’re out" />
              <div className="mx-auto max-w-[720px]">
                <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:gap-4">
                  {section.round.chips.map((c, i) => (
                    <span
                      key={c}
                      className={`whitespace-nowrap rounded-pill px-2.5 py-1 text-xs font-extrabold ${
                        i === 0 ? 'bg-success-500/20 text-success-700' : i === 1 ? 'bg-mist text-muted' : 'bg-warning-400/30 text-warning-800'
                      }`}
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {section.round.standing.map((p) => (
                    <div
                      key={p.name}
                      className={`flex items-center gap-3 rounded-card border bg-surface px-4 py-3.5 ${p.settled ? 'border-success-500/40' : 'border-warning-400/50'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-pill font-black ${
                          p.settled ? 'bg-success-500/20 text-success-700' : 'bg-warning-400/30 text-warning-800'
                        }`}
                      >
                        {p.settled ? '✓' : '…'}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-extrabold text-ink">{p.name}</span>
                        <span className="block text-sm text-muted">{p.detail}</span>
                      </span>
                    </div>
                  ))}
                </div>
                {section.round.out.length ? (
                  <>
                    <p className="mb-2.5 mt-6 t-caption text-muted">Out this round</p>
                    <Card>
                      <ul>
                        {section.round.out.map((p, i) => (
                          <li key={p.name} className={`flex justify-between gap-2.5 px-3.5 py-2.5 text-sm ${i ? 'border-t border-border-subtle' : ''}`}>
                            <span className="text-muted line-through">{p.name}</span>
                            <span className="whitespace-nowrap text-muted">{p.detail}</span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  </>
                ) : null}
              </div>
            </Band>
          ) : null}
          {section.honours ? (
            <Band tinted>
              <SectionHead title="Rounds won" lead={section.honours.lead} />
              <Card className="mx-auto mt-7 max-w-[720px]">
                {section.honours.groups.map((g, i) => (
                  <div key={g.label} className={`flex flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:gap-4 ${i ? 'border-t border-border-subtle' : ''}`}>
                    <span className="w-[140px] shrink-0 text-sm font-black" style={{ color: look(shell).onPage }}>
                      {g.label}
                    </span>
                    <span className="text-sm text-ink">{g.names.join(', ')}</span>
                  </div>
                ))}
              </Card>
            </Band>
          ) : null}
        </>
      )
    case 'table':
      return (
        <Band id="standings">
          <SectionHead title={section.board.title} lead={section.board.lead} />
          <div className="mx-auto mt-7 grid max-w-[1040px] grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div>
              <p className="mb-2.5 t-caption text-muted">The pool · who’s closest</p>
              {section.board.rows.length ? <Board shell={shell} board={section.board} /> : <Empty />}
              <p className="mt-3 text-sm leading-normal text-muted">Everyone’s predicted table stays off this page.</p>
            </div>
            {section.real ? (
              <div>
                <p className="mb-2.5 t-caption text-muted">{section.real.title}</p>
                <Card>
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-snow/60">
                        {['#', 'Club', 'P', 'GD', 'Pts'].map((c, i) => (
                          <th key={c} scope="col" className={`px-2 py-3 t-caption text-muted sm:px-3.5 ${i < 2 ? 'text-left' : i === 4 ? 'text-right' : 'text-center'}`}>
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.real.rows.map((r, idx) => {
                        const zone = r.rank <= 4 ? 'bg-primary-500' : r.rank > section.real!.rows.length - 3 ? 'bg-danger-400' : 'bg-transparent'
                        return (
                          <tr key={`${r.club}-${idx}`} className="border-t border-border-subtle">
                            <td className="whitespace-nowrap px-2 py-2 sm:px-3.5">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={`h-4 w-[3px] rounded-[2px] ${zone}`} />
                                <span className="t-num text-sm text-muted">{r.rank}</span>
                              </span>
                            </td>
                            <td className="px-2 py-2 text-sm font-bold text-ink sm:px-3.5">{r.club}</td>
                            <td className="px-2 py-2 text-center t-num text-xs text-muted sm:px-3.5">{r.played}</td>
                            <td className="px-2 py-2 text-center t-num text-xs text-muted sm:px-3.5">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                            <td className="px-2 py-2 text-right t-num text-sm text-ink sm:px-3.5">{r.points}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="border-t border-border-subtle bg-snow px-4 py-3.5 text-sm text-muted">Blue: top four · red: bottom three</div>
                </Card>
              </div>
            ) : null}
          </div>
        </Band>
      )
  }
}

function Empty() {
  return (
    <div className="mx-auto max-w-md rounded-card border border-border-subtle bg-snow px-6 py-10 text-center text-sm text-muted">
      Standings appear after the first match.
    </div>
  )
}

function Calls({ shell, calls }: { shell: LandingShell; calls: NonNullable<Extract<LandingView['section'], { kind: 'pickem' }>['calls']> }) {
  return (
    <Band id="calls">
      <SectionHead title="Call of the week" lead={calls.lead} />
      <div className="mx-auto mt-7 max-w-[720px]">
        <div className="rounded-card border bg-surface p-5 text-center shadow-card sm:p-6" style={{ borderColor: shell.button }}>
          <p className="t-caption" style={{ color: look(shell).onPage }}>
            Call of the week · {calls.top.got}
          </p>
          <p className="mb-1 mt-2.5 text-xl font-black text-ink sm:text-2xl">{calls.top.match}</p>
          <p className="text-base text-muted">{calls.top.who}</p>
        </div>
        {calls.more.length ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {calls.more.map((c) => (
              <div key={c.match} className="rounded-card border border-border-subtle bg-surface px-4 py-3.5 shadow-card">
                <p className="text-base font-extrabold text-ink">{c.match}</p>
                <p className="mt-1 text-sm text-muted">
                  {c.got} · {c.who}
                </p>
              </div>
            ))}
          </div>
        ) : null}
        {calls.leader ? <p className="mt-4 text-center text-sm text-muted">{calls.leader}</p> : null}
      </div>
    </Band>
  )
}

function FightCard({ shell, card }: { shell: LandingShell; card: NonNullable<Extract<LandingView['section'], { kind: 'showdown' }>['fightCard']> }) {
  const L = look(shell)
  return (
    <section id="fight-card" className="scroll-mt-16 px-4 py-9 text-center sm:px-6 sm:py-14" style={{ background: L.gradient, color: L.text }}>
      <p className="t-caption" style={{ color: L.caption }}>
        {card.caption}
      </p>
      <h2 className="mt-2 text-2xl font-black sm:text-4xl">{card.title}</h2>
      <p className="mx-auto mt-1.5 max-w-[540px] text-sm" style={{ color: L.t70 }}>Each one settles after the matchweek’s last match. Records are wins, ties and losses.</p>
      <div className="mx-auto mt-6 grid max-w-[820px] grid-cols-1 gap-3 text-left sm:grid-cols-2">
        {card.duels.map((d) => (
          <div key={`${d.a.name}-${d.b.name}`} className="flex items-center gap-2.5 rounded-[20px] border px-4 py-4" style={{ borderColor: L.panelEdge, background: L.panel }}>
            <div className="min-w-0 flex-1">
              <p className="break-words text-base font-black sm:text-lg">{d.a.name}</p>
              <p className="mt-0.5 t-num text-xs" style={{ color: L.panelSoft }}>{d.a.record}</p>
            </div>
            <span className="shrink-0 rounded-pill px-2.5 py-1 text-xs font-black tracking-wide" style={{ background: L.heroButton, color: L.onHeroButton }}>
              VS
            </span>
            <div className="min-w-0 flex-1 text-right">
              <p className="break-words text-base font-black sm:text-lg">{d.b.name}</p>
              <p className="mt-0.5 t-num text-xs" style={{ color: L.panelSoft }}>{d.b.record}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Results({ shell, results }: { shell: LandingShell; results: NonNullable<Extract<LandingView['section'], { kind: 'showdown' }>['results']> }) {
  return (
    <Band>
      <SectionHead title="Last week’s results" lead={results.lead} />
      <Card className="mx-auto mt-7 max-w-[720px]">
        {results.rows.map((r, i) => (
          <div key={`${r.winner}-${r.loser}`} className={`flex items-center gap-3 px-4 py-3 ${i ? 'border-t border-border-subtle' : ''}`}>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2.5">
              <span className="break-words text-sm font-extrabold text-ink sm:flex-1">{r.winner}</span>
              <span className="hidden t-num text-sm text-ink sm:inline">{r.winnerPoints}</span>
              <span className="hidden text-muted sm:inline">–</span>
              <span className="hidden t-num text-sm text-muted sm:inline">{r.loserPoints}</span>
              <span className="break-words text-sm text-muted sm:flex-1 sm:text-right">{r.loser}</span>
            </span>
            <span className="flex flex-col items-end gap-0.5 sm:hidden">
              <span className="t-num text-sm text-ink">{r.winnerPoints}</span>
              <span className="t-num text-sm text-muted">{r.loserPoints}</span>
            </span>
            <span className="whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-extrabold" style={{ background: `${shell.button}40`, color: look(shell).onPage }}>
              {r.tie ? '+250 each' : '+500'}
            </span>
          </div>
        ))}
      </Card>
    </Band>
  )
}
