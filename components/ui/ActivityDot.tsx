// The Activity dot itself — the app's NotificationDot (mobile/components/ui/NotificationDot.tsx) on
// the web: 10px, danger red, with a ring of the surface colour so it lifts off an icon. A dot, never
// a number (Decision 19). Decorative: the link it sits on carries the words (ACTIVITY_DOT_LABEL).

export function ActivityDot({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block w-2.5 h-2.5 rounded-full bg-danger-500 ring-2 ring-surface ${className}`}
    />
  )
}
