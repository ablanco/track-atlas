"use client";

import {
  locales,
  isSupportedLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import { languageNames } from "@/i18n/languages";
import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type EmailPreferenceNamespace =
  "Settings.discussion" | "DigestPreferences";

export type EmailPreferenceEndpoint =
  "/api/discussion-preferences" | "/api/digest-preferences";

export type EmailPreferenceValues = {
  enabled: boolean;
  locale: SupportedLocale | null;
};

export type EmailPreferenceError = "unavailable" | "unauthorized";

export type EmailPreferenceFormProps = {
  endpoint: EmailPreferenceEndpoint;
  namespace: EmailPreferenceNamespace;
};

export function normalizeEmailPreferences(
  value: EmailPreferenceValues,
  siteLocale: string,
): EmailPreferenceValues {
  return {
    ...value,
    locale: value.locale ?? (isSupportedLocale(siteLocale) ? siteLocale : "en"),
  };
}

export function classifyEmailPreferenceError(
  cause: unknown,
): EmailPreferenceError {
  return cause instanceof Error && cause.message === "unauthorized"
    ? "unauthorized"
    : "unavailable";
}

async function parseEmailPreferenceResponse(
  response: Response,
): Promise<EmailPreferenceValues> {
  if (!response.ok) {
    throw Error(response.status === 401 ? "unauthorized" : "unavailable");
  }
  return (await response.json()) as EmailPreferenceValues;
}

export async function loadEmailPreferences({
  endpoint,
  siteLocale,
  signal,
  fetchImpl = fetch,
}: {
  endpoint: EmailPreferenceEndpoint;
  siteLocale: string;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<EmailPreferenceValues> {
  const response = await fetchImpl(endpoint, {
    cache: "no-store",
    signal,
  });
  return normalizeEmailPreferences(
    await parseEmailPreferenceResponse(response),
    siteLocale,
  );
}

export async function saveEmailPreferences({
  endpoint,
  data,
  signal,
  fetchImpl = fetch,
}: {
  endpoint: EmailPreferenceEndpoint;
  data: EmailPreferenceValues;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<EmailPreferenceValues> {
  const response = await fetchImpl(endpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
    signal,
  });
  return parseEmailPreferenceResponse(response);
}

export function subscribePreferenceLifecycle(
  targetWindow: Pick<EventTarget, "addEventListener" | "removeEventListener">,
  targetDocument: Pick<
    EventTarget,
    "addEventListener" | "removeEventListener"
  > & { readonly visibilityState: DocumentVisibilityState },
  callbacks: {
    onHide: () => void;
    onRestore: () => void;
    onDiscard: () => void;
  },
): () => void {
  function restore() {
    if (targetDocument.visibilityState === "hidden") return;
    callbacks.onRestore();
  }
  function visibility() {
    if (targetDocument.visibilityState === "hidden") callbacks.onHide();
    else restore();
  }
  function show(event: Event) {
    if ((event as PageTransitionEvent).persisted) restore();
  }
  targetWindow.addEventListener("pagehide", callbacks.onHide);
  targetWindow.addEventListener("pageshow", show);
  targetWindow.addEventListener("focus", restore);
  targetDocument.addEventListener("visibilitychange", visibility);
  return () => {
    // Discard state for React Activity navigation as well as tab hiding.
    callbacks.onDiscard();
    targetWindow.removeEventListener("pagehide", callbacks.onHide);
    targetWindow.removeEventListener("pageshow", show);
    targetWindow.removeEventListener("focus", restore);
    targetDocument.removeEventListener("visibilitychange", visibility);
  };
}

export function EmailPreferenceForm({
  endpoint,
  namespace,
}: EmailPreferenceFormProps) {
  const t = useTranslations(namespace);
  const siteLocale = useLocale();
  const id = useId();
  const [data, setData] = useState<EmailPreferenceValues | null>(null);
  const [error, setError] = useState<EmailPreferenceError | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) alert.current?.focus({ preventScroll: true });
  }, [error]);

  useEffect(() => {
    function discard() {
      read.current?.abort();
      write.current?.abort();
      write.current = null;
      setData(null);
      setError(null);
      setSaved(false);
      setPending(false);
    }
    function hide() {
      discard();
      setHidden(true);
    }
    function restore() {
      discard();
      setHidden(false);
      setAttempt((value) => value + 1);
    }
    return subscribePreferenceLifecycle(window, document, {
      onHide: hide,
      onRestore: restore,
      onDiscard: discard,
    });
  }, []);

  useEffect(() => {
    if (hidden) return;
    const controller = new AbortController();
    read.current = controller;
    loadEmailPreferences({
      endpoint,
      siteLocale,
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(classifyEmailPreferenceError(cause));
        }
      });
    return () => controller.abort();
  }, [attempt, endpoint, hidden, siteLocale]);

  async function save() {
    if (!data || write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const value = await saveEmailPreferences({
        endpoint,
        data,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setData(value);
        setSaved(true);
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = classifyEmailPreferenceError(cause);
      if (code === "unauthorized") setData(null);
      setError(code);
    } finally {
      if (write.current === controller) {
        write.current = null;
        setPending(false);
      }
    }
  }

  return (
    <section className="border-b border-border py-7">
      <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight">
        {t("title")}
      </h2>
      <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
        {t("description")}
      </p>
      <form
        aria-labelledby={`${id}-title`}
        aria-busy={pending}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="mt-5 space-y-5"
      >
        {error && (
          <Alert ref={alert} role="alert" tabIndex={-1} variant="destructive">
            {t(error)}
            {error === "unauthorized" && (
              <>
                {" "}
                <Link
                  href="/"
                  className="underline underline-offset-4 transition-colors hover:text-destructive/80"
                >
                  {t("home")}
                </Link>
              </>
            )}
          </Alert>
        )}
        {data ? (
          <>
            <fieldset disabled={pending} className="space-y-5">
              <Field orientation="horizontal">
                <Switch
                  id={`${id}-enabled`}
                  checked={data.enabled}
                  disabled={pending}
                  onCheckedChange={(enabled) => {
                    setData({ ...data, enabled });
                    setSaved(false);
                  }}
                />
                <FieldLabel htmlFor={`${id}-enabled`} className="min-h-11">
                  {t("enabled")}
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-locale`}>{t("locale")}</FieldLabel>
                <Select
                  value={data.locale}
                  disabled={pending}
                  items={locales.map((value) => ({
                    value,
                    label: languageNames[value],
                  }))}
                  onValueChange={(locale) => {
                    if (isSupportedLocale(locale)) {
                      setData({ ...data, locale });
                      setSaved(false);
                    }
                  }}
                >
                  <SelectTrigger id={`${id}-locale`} className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {locales.map((locale) => (
                      <SelectItem key={locale} value={locale} lang={locale}>
                        {languageNames[locale]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Button type="submit" disabled={pending} className="min-h-11">
                {t(pending ? "pending" : "submit")}
              </Button>
            </fieldset>
            {saved && (
              <Alert role="status" variant="success">
                {t("saved")}
              </Alert>
            )}
          </>
        ) : error ? (
          error !== "unauthorized" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setError(null);
                setAttempt((value) => value + 1);
              }}
            >
              {t("retry")}
            </Button>
          )
        ) : (
          <div role="status" className="space-y-5">
            <span className="sr-only">{t("loading")}</span>
            <div className="flex items-center gap-3">
              <Skeleton className="h-6 w-11 rounded-full" />
              <Skeleton className="h-5 w-48" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-11 w-32" />
          </div>
        )}
      </form>
    </section>
  );
}
