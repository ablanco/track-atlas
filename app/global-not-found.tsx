import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cn } from "cn";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { BrandMark } from "@/components/brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { languageNames } from "@/i18n/languages";
import { locales } from "@/i18n/locales";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Mirror ThemeProvider's storage key and system fallback without hydrating a client provider.
const themeInitScript = `try{var s=localStorage.getItem("track-atlas-theme");var t=s==="light"||s==="dark"?s:window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var r=document.documentElement;r.setAttribute("data-theme",t);r.style.colorScheme=t;}catch(e){}`;

export const metadata: Metadata = {
  title: "Page not found — Track Atlas",
  description:
    "This page doesn’t exist, or the requested language isn’t supported on Track Atlas.",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return (
    <html
      lang="en"
      data-root-not-found=""
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh flex flex-col bg-background text-foreground">
        <header className="flex w-full shrink-0 items-center border-b border-border px-3 py-3 sm:px-8 sm:py-6">
          {/* Plain anchors cross out of the standalone root 404 into the localized root layout. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- crosses root layouts from standalone global-not-found */}
          <a
            href="/en"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm whitespace-nowrap text-xl font-extrabold tracking-tight text-foreground [&_svg]:size-12"
          >
            <BrandMark />
            <span>Track Atlas</span>
          </a>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8 sm:py-24"
        >
          <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
            <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <CompassIcon size={28} aria-hidden="true" focusable="false" />
            </div>
            <p className="mt-6 font-mono text-xs font-semibold tracking-wider text-muted-foreground tabular-nums">
              404
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
              Page not found
            </h1>
            <p className="mx-auto mt-3 max-w-[42ch] text-sm leading-relaxed text-pretty text-muted-foreground sm:text-base">
              This page doesn’t exist, or this language isn’t supported on Track
              Atlas yet.
            </p>
            <div className="mt-8 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- crosses root layouts from standalone global-not-found */}
              <a
                href="/en"
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "min-h-11 gap-2 px-5",
                )}
              >
                Continue in English
                <ArrowUpRightIcon
                  size={16}
                  aria-hidden="true"
                  focusable="false"
                />
              </a>
            </div>
            <nav
              aria-label="Supported languages"
              className="mt-8 border-t border-border/60 pt-6"
            >
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Available languages
              </p>
              <ul className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {locales.map((locale) => (
                  <li key={locale}>
                    <a
                      href={`/${locale}`}
                      lang={locale}
                      hrefLang={locale}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "min-h-11 px-3.5",
                      )}
                    >
                      {languageNames[locale]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        </main>
      </body>
    </html>
  );
}
