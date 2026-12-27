import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import {
  legalDocuments,
  type LegalDocument,
  getLegalRevision,
} from "@/legal/documents";
import { buildLegalDocumentMetadata } from "@/legal/metadata";

type Section = { heading: string; paragraphs: Record<string, string> };
export async function LegalDocumentPage({
  document,
  version,
}: {
  document: string;
  version?: string;
}) {
  const revision = getLegalRevision(document, version);
  if (!revision) notFound();
  const t = await getTranslations("Legal");
  const sectionPrefix = `legal-${await getLocale()}-${document}-${revision.version}-${version ? "revision" : "current"}`;
  const content = await getTranslations(
    `Legal.documents.${document}.${revision.messageKey}`,
  );
  const sections = content.raw("sections") as Record<string, Section>;
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <article>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">
          {content("title")}
        </h1>
        <p className="mt-3 text-sm tabular-nums text-muted-foreground">
          {t("version", {
            version: revision.version,
            date: revision.effectiveDate,
          })}
        </p>
        <nav
          aria-label={t("contents")}
          className="my-8 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
        >
          <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground">
            {t("contents")}
          </p>
          <ol className="list-decimal space-y-1 pl-5 tabular-nums">
            {Object.entries(sections).map(([id, section]) => (
              <li key={id}>
                <a
                  className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                  href={`#${sectionPrefix}-${id}`}
                >
                  {section.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div data-legal-text>
          {Object.entries(sections).map(([id, section]) => (
            <section
              key={id}
              aria-labelledby={`${sectionPrefix}-${id}`}
              className="mt-8"
            >
              <h2
                id={`${sectionPrefix}-${id}`}
                className="scroll-mt-6 text-xl font-semibold tracking-tight text-balance"
              >
                {section.heading}
              </h2>
              {Object.entries(section.paragraphs).map(([key, text]) => (
                <p
                  key={key}
                  className="mt-3 max-w-[65ch] leading-7 text-pretty"
                >
                  {text}
                </p>
              ))}
            </section>
          ))}
        </div>
      </article>
      <nav
        aria-label={t("history")}
        className="mt-8 space-y-2 border-t pt-5 text-sm"
      >
        <p>
          <Link
            className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
            href={`/legal/${document}/${revision.version}`}
          >
            {t("permalink")}
          </Link>
        </p>
        {version && (
          <p>
            <Link
              className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
              href={`/legal/${document}`}
            >
              {t("current")}
            </Link>
          </p>
        )}
        <h2 className="pt-2 font-semibold tracking-tight">{t("history")}</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          {legalDocuments[document as LegalDocument].revisions.map((item) => (
            <li key={item.version}>
              <Link
                className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                href={`/legal/${document}/${item.version}`}
              >
                {item.version}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav
        aria-label={t("contact")}
        className="mt-8 flex flex-wrap gap-x-4 gap-y-1 border-t pt-5 text-sm"
      >
        <a
          href="mailto:privacy@trackatlas.net"
          className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
        >
          {t("contact")}
        </a>
        <a
          href="https://www.aepd.es/"
          className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
        >
          {t("authority")}
        </a>
      </nav>
    </main>
  );
}

export async function legalDocumentMetadata(
  document: string,
  version?: string,
): Promise<Metadata> {
  return buildLegalDocumentMetadata(document, version, {
    getTitle: async (doc, messageKey) => {
      const t = await getTranslations(`Legal.documents.${doc}.${messageKey}`);
      return t("title");
    },
    getDescription: async (doc) => {
      const t = await getTranslations("Legal.descriptions");
      return t(doc);
    },
    onNotFound: notFound,
  });
}
