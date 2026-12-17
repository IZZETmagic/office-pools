'use client'

/**
 * The last resort: shown only when the root layout itself fails, so nothing the layout provides
 * is here — not the stylesheet, not the theme. The colours are written out from the palette
 * (`lib/design/tokens.ts` and `app/globals.css`: snow, ink, neutral-600, primaryFill, mist) so the page still looks like
 * SportPool. It used to say "Go to Dashboard", a name the menu dropped.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const button = {
    padding: '10px 18px',
    borderRadius: 18,
    border: 'none',
    fontWeight: 700,
    fontSize: 15,
    cursor: 'pointer',
    textDecoration: 'none',
    display: 'inline-block',
  } as const
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          background: '#F7F8FC',
          color: '#1B2340',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 15, color: '#636E8E', margin: '0 0 24px' }}>
            SportPool didn&apos;t load. Try again, or go back to Home.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={reset} style={{ ...button, background: '#2B57D9', color: '#FFFFFF' }}>
              Try again
            </button>
            <a href="/dashboard" style={{ ...button, background: '#EEF1F8', color: '#1B2340' }}>
              Go to Home
            </a>
          </div>
        </div>
      </body>
    </html>
  )
}
