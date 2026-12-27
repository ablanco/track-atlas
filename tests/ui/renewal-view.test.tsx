import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { locales } from "@/i18n/locales";
import { RenewalUnavailable } from "@/app/[locale]/accept-legal/renewal-view";

test("RenewalUnavailable renders main landmark, h1 heading, and destructive alert across all locales", async () => {
  for (const locale of locales) {
    const catalog = JSON.parse(
      await readFile(
        new URL(`../../messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    ) as {
      LegalRenewal: { title: string };
      AccountEmails: { ui: { unavailable: string } };
    };
    const html = renderToStaticMarkup(
      <RenewalUnavailable
        title={catalog.LegalRenewal.title}
        message={catalog.AccountEmails.ui.unavailable}
      />,
    );
    assert.match(html, /<main[^>]*id="main-content"[^>]*tabindex="-1"/i);
    assert.match(html, /<h1\b[^>]*>[\s\S]*?<\/h1>/);
    assert.ok(html.includes(catalog.LegalRenewal.title));
    assert.match(html, /role="alert"/);
    assert.match(html, /text-destructive/);
    assert.ok(html.includes(catalog.AccountEmails.ui.unavailable));
  }
});
