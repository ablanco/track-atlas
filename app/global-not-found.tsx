import type { Metadata } from "next";
import { cn } from "cn";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { BrandMark } from "@/components/brand-mark";
import { NotFoundCard } from "@/components/not-found-card";
import { buttonVariants } from "@/components/ui/button";
import { languageNames } from "@/i18n/languages";
import { locales } from "@/i18n/locales";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import { geistMono, geistSans } from "./fonts";
import "./globals.css";

// Mirror ThemeProvider's storage key and system fallback without hydrating a client provider.
const themeInitScript = `try{var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var t=s==="light"||s==="dark"?s:window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var r=document.documentElement;r.setAttribute("data-theme",t);r.style.colorScheme=t;}catch(e){}`;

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
      data-scroll-behavior="smooth"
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
        <NotFoundCard
          icon={<CompassIcon size={28} aria-hidden="true" focusable="false" />}
          title="Page not found"
          description="This page doesn’t exist, or this language isn’t supported on Track Atlas yet."
          actions={
            /* eslint-disable-next-line @next/next/no-html-link-for-pages -- crosses root layouts from standalone global-not-found */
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
          }
          footer={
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
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[min(var(--radius-md),10px)] border border-border bg-background px-3.5 text-sm font-medium whitespace-nowrap text-foreground shadow-xs transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 ease-out outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
                    >
                      {languageNames[locale]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          }
        />
      </body>
    </html>
  );
}
