import type { Metadata } from "next";
import { localizedAlternates } from "@/i18n/locales";
import { getLegalRevision, type LegalDocument } from "./documents";

export type LegalDocumentMetadataDeps = {
  getTitle: (document: LegalDocument, messageKey: string) => Promise<string>;
  getDescription: (document: LegalDocument) => Promise<string>;
  onNotFound: () => never;
};

export function legalDocumentPath(document: LegalDocument, version?: string) {
  return version ? `/legal/${document}/${version}` : `/legal/${document}`;
}

export async function buildLegalDocumentMetadata(
  document: string,
  version: string | undefined,
  deps: LegalDocumentMetadataDeps,
): Promise<Metadata> {
  const revision = getLegalRevision(document, version);
  if (!revision) deps.onNotFound();
  const doc = document as LegalDocument;
  const [title, description] = await Promise.all([
    deps.getTitle(doc, revision.messageKey),
    deps.getDescription(doc),
  ]);
  const path = legalDocumentPath(doc, version ? revision.version : undefined);
  return {
    title: `${title} — Track Atlas`,
    description,
    alternates: {
      languages: localizedAlternates(path),
    },
  };
}
