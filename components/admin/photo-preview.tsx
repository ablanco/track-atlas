"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

export function AdminPhotoPreview({ id }: { id: string }) {
  const t = useTranslations("Admin");
  const [failed, setFailed] = useState(false);
  return (
    <figure className="space-y-3 rounded-xl border border-border/60 bg-card p-5 shadow-xs">
      <figcaption className="text-sm font-medium">
        {t("photoPreview")}
      </figcaption>
      {failed ? (
        <p
          role="status"
          className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
        >
          {t("photoPreviewUnavailable")}
        </p>
      ) : (
        // Keep authenticated image requests out of the shared image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/admin/photos/${encodeURIComponent(id)}/preview`}
          alt={t("photoPreview")}
          className="max-h-96 max-w-full rounded-lg bg-muted/30 object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </figure>
  );
}
