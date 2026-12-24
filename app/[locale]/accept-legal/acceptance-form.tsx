"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { LegalAcceptanceInput } from "@/legal/acceptance-input";
import { acceptLegal } from "./actions";
export function AcceptanceForm({
  locale,
  returnTo,
  versions,
}: {
  locale: string;
  returnTo: string;
  versions: Pick<LegalAcceptanceInput, "termsVersion" | "privacyVersion">;
}) {
  const t = useTranslations("LegalRenewal");
  const id = useId();
  const errorRef = useRef<HTMLDivElement>(null);
  const [error, action, pending] = useActionState(
    acceptLegal.bind(null, locale, returnTo),
    "",
  );
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  return (
    <form action={action} aria-busy={pending} className="mt-6 space-y-5">
      {error && (
        <Alert
          ref={errorRef}
          id={`${id}-error`}
          role="alert"
          tabIndex={-1}
          variant="destructive"
        >
          {t(error as "invalid" | "unauthorized" | "unavailable")}
        </Alert>
      )}
      {(
        [
          ["termsAccepted", "termsVersion", "terms"],
          ["privacyAcknowledged", "privacyVersion", "privacy"],
        ] as const
      ).map(([name, field, document]) => (
        <div key={name}>
          <input type="hidden" name={field} value={versions[field]} />
          <label className="flex min-h-11 items-start gap-3 py-1 text-sm leading-6">
            <input
              className="mt-0.5 size-5 shrink-0 accent-primary"
              type="checkbox"
              name={name}
              required
              value="on"
              aria-invalid={error === "invalid" ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            <span>
              {t.rich(name, {
                document: (chunks) => (
                  <Link
                    className="underline underline-offset-4 transition-colors hover:text-primary"
                    href={`/legal/${document}/${versions[field]}`}
                    target="_blank"
                    rel="noopener"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>
        </div>
      ))}
      <Button type="submit" disabled={pending} className="min-h-11">
        {t(pending ? "pending" : "submit")}
      </Button>
    </form>
  );
}
