import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { locales } from "../../i18n/locales";
import {
  getLegalRevision,
  legalDocuments,
  type LegalDocument,
} from "../../legal/documents";
import {
  buildLegalDocumentMetadata,
  legalDocumentPath,
} from "../../legal/metadata";

type LegalCatalog = {
  Legal: {
    descriptions: Record<LegalDocument, string>;
    documents: Record<LegalDocument, Record<string, { title: string }>>;
  };
};

async function readLegalCatalog(locale: string): Promise<LegalCatalog> {
  return JSON.parse(
    await readFile(
      new URL(`../../messages/${locale}.json`, import.meta.url),
      "utf8",
    ),
  ) as LegalCatalog;
}

class NotFoundSignal extends Error {
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

test("legalDocumentPath formats current and versioned legal routes", () => {
  assert.equal(legalDocumentPath("terms"), "/legal/terms");
  assert.equal(legalDocumentPath("privacy"), "/legal/privacy");
  assert.equal(
    legalDocumentPath("terms", "2026-11-03"),
    "/legal/terms/2026-11-03",
  );
  assert.equal(
    legalDocumentPath("privacy", "2026-11-03.1"),
    "/legal/privacy/2026-11-03.1",
  );
});

for (const locale of locales) {
  test(`${locale} legalDocumentMetadata emits localized title, description, and alternates for current and versioned routes`, async () => {
    const catalog = await readLegalCatalog(locale);
    const deps = {
      getTitle: async (doc: LegalDocument, messageKey: string) =>
        catalog.Legal.documents[doc][messageKey].title,
      getDescription: async (doc: LegalDocument) =>
        catalog.Legal.descriptions[doc],
      onNotFound: (): never => {
        throw new NotFoundSignal();
      },
    };

    for (const document of ["terms", "privacy"] as const) {
      const currentRevision = getLegalRevision(document);
      assert.ok(currentRevision);

      const currentMeta = await buildLegalDocumentMetadata(
        document,
        undefined,
        deps,
      );
      assert.equal(
        currentMeta.title,
        `${catalog.Legal.documents[document][currentRevision.messageKey].title} — Track Atlas`,
      );
      assert.equal(
        currentMeta.description,
        catalog.Legal.descriptions[document],
      );
      assert.ok(
        typeof currentMeta.description === "string" &&
          currentMeta.description.trim().length > 0,
      );
      assert.deepEqual(
        currentMeta.alternates?.languages,
        Object.fromEntries(
          locales.map((language) => [
            language,
            `/${language}/legal/${document}`,
          ]),
        ),
      );

      for (const revision of legalDocuments[document].revisions) {
        const versionedMeta = await buildLegalDocumentMetadata(
          document,
          revision.version,
          deps,
        );
        assert.equal(
          versionedMeta.title,
          `${catalog.Legal.documents[document][revision.messageKey].title} — Track Atlas`,
        );
        assert.equal(
          versionedMeta.description,
          catalog.Legal.descriptions[document],
        );
        assert.deepEqual(
          versionedMeta.alternates?.languages,
          Object.fromEntries(
            locales.map((language) => [
              language,
              `/${language}/legal/${document}/${revision.version}`,
            ]),
          ),
        );
      }
    }
  });
}

test("legalDocumentMetadata invokes onNotFound for unknown documents and revisions", async () => {
  let called = 0;
  const deps = {
    getTitle: async () => {
      throw new Error("should not load title for unknown revision");
    },
    getDescription: async () => {
      throw new Error("should not load description for unknown revision");
    },
    onNotFound: (): never => {
      called++;
      throw new NotFoundSignal();
    },
  };

  for (const [document, version] of [
    ["other", undefined],
    ["terms", "unknown"],
    ["privacy", "2025-01-01"],
  ] as const) {
    await assert.rejects(
      () => buildLegalDocumentMetadata(document, version, deps),
      NotFoundSignal,
    );
  }
  assert.equal(called, 3);
});
