import type { chipResults } from '@/lib/league/duelChips'
import { ChipArt } from './ChipArt'

/** Each chip on a finished duel and what it did, including nothing. For the dark recap surfaces. */
export function ChipResults({ rows }: { rows: ReturnType<typeof chipResults> }) {
  return (
    <>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-3 py-3 border-t border-white/10">
          <ChipArt chip={r.chip} size={40} />
          <span className="t-body text-white/70 flex-1 min-w-0 text-left">{r.label}</span>
          <span className={`text-white text-right ${/\d/.test(r.value) ? 't-num t-num-extrabold' : 't-body font-bold'}`}>
            {r.value}
          </span>
        </div>
      ))}
    </>
  )
}
