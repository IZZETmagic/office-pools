import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Nunito } from "next/font/google";
import { GoogleTagManager } from "@next/third-parties/google";
import "./globals.css";
import Footer from "@/components/ui/Footer";

import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/ThemeProvider";
import { PresenceProvider } from "@/components/presence/PresenceProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

/*
 * ⚠ ANTON IS GONE, 2026-09-01. Showdown's duel card carried a second, condensed
 * display face for a day; Ryan's call after seeing it beside the Nunito version
 * is that the app has one voice. `t-display` in globals.css is now a Nunito
 * WEIGHT treatment rather than a second family, and the scoping rule on it
 * still stands — the thing that leaks is the treatment, not just the font.
 *
 * The saving is real and worth not giving back: Anton was downloaded on every
 * page in the app to serve three Showdown screens.
 */

export const viewport: Viewport = {
  // palette.primary from mobile/theme/colors.ts. Keep in step with `theme_color` in
  // public/manifest.json — these two paint the PWA/browser chrome.
  themeColor: "#3B6EFF",
  viewportFit: "cover",
  // Resize the layout when the on-screen keyboard appears, rather than letting
  // the browser overlay it and pan the visual viewport. Without this, focusing
  // the banter composer scrolled the pool header and tab strip out of view and
  // did not bring them back. Chrome/Android honours it directly; iOS Safari
  // still pans, which CommunityTab compensates for by offsetTop.
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://sportpool.io"),
  title: {
    default: "SportPool - Prediction Pools for You and Your Group",
    template: "%s | SportPool",
  },
  // Deliberately names no tournament. This said "FIFA World Cup 2026" for weeks
  // after the final, which is what Google and every shared link kept showing.
  // What is actually running belongs in app/competitions.ts, not in metadata.
  description: "Run a prediction pool for whatever your group is watching. Set the scoring, share one link, and watch the leaderboard move as results come in.",
  manifest: "/manifest.json",
  // apple points at a dedicated 180x180 rather than reusing the 192. iOS scales
  // whatever it is given, but 180 is the size it actually wants for the home
  // screen, and the file has no transparent pixels — iOS paints those black
  // rather than letting them through, which the source tile's rounded corners
  // would otherwise have done.
  icons: {
    icon: "/icons/icon-192x192.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SportPool",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://sportpool.io",
    siteName: "SportPool",
    title: "SportPool - Prediction Pools for You and Your Group",
    description: "Run a prediction pool for whatever your group is watching. Set the scoring, share one link, and watch the leaderboard move as results come in.",
    // Alt describes the PICTURE, not the product — a screen reader announcing
    // this in a chat thread should say what unfurled, and the title and
    // description right beside it already carry the pitch.
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "The SportPool logo: the SP mark beside the SportPool wordmark, on brand blue." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SportPool - Prediction Pools for You and Your Group",
    description: "Run a prediction pool for whatever your group is watching. Set the scoring, share one link, and watch the leaderboard move as results come in.",
    images: [{ url: "/og-image.png", alt: "The SportPool logo: the SP mark beside the SportPool wordmark, on brand blue." }],
  },
  verification: {
    google: "googlebbdfb25f2108115e",
  },
  keywords: ["prediction pool", "pick'em league", "office pool", "football predictions", "soccer predictions", "Premier League pool", "free prediction pool"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Prevent flash-of-wrong-theme by reading localStorage before first paint */}
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            var cm = localStorage.getItem('sport-pool-color-mode');
            if (cm === 'dark' || (cm !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
              document.documentElement.classList.add('dark');
            }
          } catch(e) {}
        `}} />
      </head>
      {process.env.NEXT_PUBLIC_GTM_ID && (
        <GoogleTagManager gtmId={process.env.NEXT_PUBLIC_GTM_ID} />
      )}
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${nunito.variable} antialiased`}
      >
        <ThemeProvider>
          <ToastProvider>
            {/* App-wide presence: no-ops for anonymous visitors (local
                session check only — no network), so it's safe on
                marketing pages too. */}
            <PresenceProvider>
              {/* ⭐ THE FOOTER SITS ON THE BOTTOM EDGE OF A SHORT PAGE (Ryan, 2026-12-19: "the footer
                  section is not sticky at the bottom on pages that are less than the screen size").
                  Every page's outer wrapper is `min-h-screen`, so it was a full window tall and the
                  footer always started just below the fold — 49px of scrolling to find it on Profile.
                  Now the body is one column at least a window tall; the page takes what is left above
                  the footer and grows past it when it is long. Done here, once, rather than in each of
                  the ~30 page wrappers: `[&>.min-h-screen]` turns a direct child's full-window minimum
                  into "fill the space", so a page keeps its own background down to the footer.
                  ⚠ Not `flex-1`: its zero basis lets a column item shrink below its content in some
                  browsers. Grow, never shrink. ⚠ The TV boards opt out (they use `min-h-dvh`): a board
                  on a television is the whole screen and the footer stays below it, as before.
                  ⚠⚠ A CENTRED PAGE KEEPS ITS FULL WIDTH: `[&>.mx-auto]:w-full`. In a column, a child
                  with auto side margins does not stretch — it shrinks to its content. Pages whose own
                  root is `max-w-… mx-auto` (the avatar editor, a pool's upgrade page) were laid out in
                  a block before this column, where that meant "full width up to the max". The avatar
                  editor collapsed to 300px on desktop (Ryan, 2026-12-23: "looks like it has gotten
                  squished"). Only page roots are touched; nothing that is a page root sets a width. */}
              <div className="flex min-h-dvh flex-col">
                <div className="flex grow shrink-0 flex-col [&>.min-h-screen]:min-h-0 [&>.min-h-screen]:grow [&>.min-h-screen]:shrink-0 [&>.mx-auto]:w-full">
                  {children}
                </div>
                <Footer />
              </div>
            </PresenceProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
