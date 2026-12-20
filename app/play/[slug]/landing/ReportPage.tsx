'use client'

import { useId, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from '@/lib/pools/landingReports'

// "Report this page" — the link in a landing page's footer and its form (Customize Design step 9).
// No sign-in needed. Mockup: Customize Design canvas → More screens → Report (a sheet on phones; the
// Modal is one there, and a dialog on desktop).

export function ReportPage({ slug }: { slug: string }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const close = () => {
    setOpen(false)
    setError(null)
    if (sent) {
      setSent(false)
      setReason(null)
      setDetails('')
    }
  }

  const send = async () => {
    if (!reason) return setError('Choose what’s wrong.')
    setSending(true)
    setError(null)
    try {
      const res = await fetch(`/api/play/${encodeURIComponent(slug)}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, details }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) return setError(json.error ?? 'That didn’t send. Try again.')
      setSent(true)
    } catch {
      setError('That didn’t send. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="font-bold text-primary-text hover:underline">
        Report this page
      </button>
      <Modal isOpen={open} onClose={close} title="Report this page" size="sm">
        {sent ? (
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-6 pt-4 text-left sm:px-6">
            <p className="text-base text-ink">Thanks. We’ll take a look.</p>
            <Button type="button" fullWidth onClick={close}>
              Done
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-6 pt-4 text-left sm:px-6">
            <p className="text-sm text-muted">sportpool.io/play/{slug} · We don’t need your name.</p>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-extrabold text-ink">What’s wrong?</legend>
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-control border px-3.5 py-3 text-sm font-bold text-ink ${
                    reason === r.id ? 'border-primary-600 bg-primary-600/5' : 'border-border-default'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${id}-why`}
                    value={r.id}
                    checked={reason === r.id}
                    onChange={() => setReason(r.id)}
                    className="h-[18px] w-[18px] accent-primary-600"
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <label htmlFor={`${id}-more`} className="text-sm font-extrabold text-ink">
              Anything else we should know? <span className="font-medium text-muted">(optional)</span>
            </label>
            <textarea
              id={`${id}-more`}
              rows={2}
              maxLength={REPORT_DETAILS_MAX}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="resize-none rounded-control border border-border-default bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:ring-2 focus:ring-primary-600/40"
            />
            {error ? <p className="text-sm font-bold text-red-text">{error}</p> : null}
            <Button type="button" fullWidth onClick={send} loading={sending} disabled={!reason}>
              Send report
            </Button>
          </div>
        )}
      </Modal>
    </>
  )
}
