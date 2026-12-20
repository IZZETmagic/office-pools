// =============================================================
// "Report this page" on a landing page (Customize Design step 9 — migration 220)
// =============================================================
// Anyone who lands on a public page can report it, signed in or not. A super admin reads the
// reports in Super Admin → Customize Design and can take the page down ("This page isn't
// available") or dismiss them. Mockup: Customize Design canvas → More screens → Report.
//
// Pure: the reasons, the check on what was sent, and the limits. The route does the rest.
// =============================================================

export const REPORT_REASONS = [
  { id: 'impersonation', label: 'Pretending to be someone else' },
  { id: 'offensive', label: 'An offensive name or picture' },
  { id: 'scam', label: 'A scam, or asking for money' },
  { id: 'other', label: 'Something else' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['id']

export const REPORT_DETAILS_MAX = 500

/** One address may file this many reports an hour, across all pages. */
export const REPORTS_PER_HOUR = 5

/** A second report of the same page from the same address within a day is accepted and ignored. */
export const SAME_PAGE_WINDOW_HOURS = 24

export function reasonLabel(id: string): string {
  return REPORT_REASONS.find((r) => r.id === id)?.label ?? 'Something else'
}

/** The report as sent, checked. */
export function readReport(body: unknown): { ok: true; reason: ReportReason; details: string | null } | { ok: false; error: string } {
  const b = (body ?? {}) as { reason?: unknown; details?: unknown }
  const reason = REPORT_REASONS.find((r) => r.id === b.reason)?.id
  if (!reason) return { ok: false, error: 'Choose what’s wrong.' }
  if (b.details != null && typeof b.details !== 'string') return { ok: false, error: 'That didn’t send. Try again.' }
  const details = typeof b.details === 'string' ? b.details.trim() : ''
  if (details.length > REPORT_DETAILS_MAX) return { ok: false, error: `Keep it under ${REPORT_DETAILS_MAX} characters.` }
  return { ok: true, reason, details: details || null }
}
