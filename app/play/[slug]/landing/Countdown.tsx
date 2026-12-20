'use client'

import { useEffect, useState } from 'react'

// A ticking countdown to a kickoff. Its own client island, so the once-a-second tick re-renders
// only the four tiles. `suppressHydrationWarning` on the digits: the server renders one second and
// the client re-anchors on mount — expected for a live clock, not a real mismatch.

type TimeLeft = { days: number; hours: number; minutes: number; seconds: number }

function timeLeft(targetMs: number): TimeLeft {
  const diff = Math.max(0, targetMs - Date.now())
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff / 3_600_000) % 24),
    minutes: Math.floor((diff / 60_000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  }
}

export function Countdown({ kickoff, accent, main }: { kickoff: string; accent: string; main: string }) {
  const target = new Date(kickoff).getTime()
  const [left, setLeft] = useState(() => timeLeft(target))
  useEffect(() => {
    const id = setInterval(() => setLeft(timeLeft(target)), 1000)
    return () => clearInterval(id)
  }, [target])
  const units = [
    { value: left.days, label: 'Days' },
    { value: left.hours, label: 'Hrs' },
    { value: left.minutes, label: 'Min' },
    { value: left.seconds, label: 'Sec' },
  ]
  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2.5">
      {units.map((u, i) => (
        <div key={u.label} className="flex items-center gap-1.5 sm:gap-2.5">
          <div className="flex flex-col items-center gap-1.5">
            <span
              suppressHydrationWarning
              className="grid h-12 w-12 place-items-center rounded-control bg-ink/5 text-xl t-num t-num-extrabold sm:h-[60px] sm:w-[60px] sm:text-2xl"
              style={{ borderBottom: `2px solid ${accent}`, color: main }}
            >
              {String(u.value).padStart(2, '0')}
            </span>
            <span className="t-detail font-bold text-muted">{u.label}</span>
          </div>
          {i < 3 ? <span aria-hidden="true" className="mb-5 font-extrabold text-muted">:</span> : null}
        </div>
      ))}
    </div>
  )
}
