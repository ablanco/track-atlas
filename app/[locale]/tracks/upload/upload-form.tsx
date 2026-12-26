"use client";
import type { GpxUploadPreview } from "@/tracks/gpx-preview";
import { PhotoPicker } from "@/components/photo-picker";
import { usePhotoDrafts } from "@/components/use-photo-drafts";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import {
  type ActivityType,
  TRACK_LIMITS,
  tagKey,
  TrackError,
  trimmedCodePointLength,
} from "@/tracks/validation";
import { InputCounter } from "@/components/input-counter";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
  FieldGroup,
} from "@/components/ui/field";
import { ActivityGrid } from "./activity-grid";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  UploadAttempt,
  type UploadAttemptState,
  type UploadAcknowledgement,
} from "@/tracks/upload-attempt";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";

type FieldName =
  | "name"
  | "description"
  | "file"
  | "activity"
  | "difficulty"
  | "tags"
  | "visibility";
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
export function UploadForm({ ownerId }: { ownerId: string }) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const t = useTranslations("Tracks");
  const router = useRouter();
  const previewHeadingId = useId();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    file: File;
    title: string;
    value?: GpxUploadPreview;
    error?: TrackError;
  } | null>(null);
  const [previewRun, setPreviewRun] = useState(0);
  const photos = usePhotoDrafts();
  const photosBusy = !photos.ready;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [activity, setActivity] = useState<ActivityType | null>(null);
  const [difficulty, setDifficulty] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [tagError, setTagError] = useState("");
  const [tagStatus, setTagStatus] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldName, boolean>>>({});
  const [error, setError] = useState("");
  const [invalidSegment, setInvalidSegment] = useState<number | null>(null);
  const [invalidTrack, setInvalidTrack] = useState<number | null>(null);
  const [attempt] = useState(() => new UploadAttempt());
  const [attemptState, setAttemptState] =
    useState<UploadAttemptState>("editable");
  const pending = attemptState === "pending";
  const uncertain = attemptState === "uncertain";
  const file = useRef<HTMLInputElement>(null);
  const tagInput = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && !pending) summary.current?.focus();
  }, [error, pending]);
  const currentPreview =
    preview?.file === selectedFile && preview?.title === name ? preview : null;
  useEffect(() => {
    if (!selectedFile) return;
    let live = true;
    let worker: Worker;
    try {
      worker = new Worker(
        new URL("../../../../tracks/gpx-preview.worker.ts", import.meta.url),
      );
    } catch {
      queueMicrotask(() => {
        if (live)
          setPreview({
            file: selectedFile,
            title: name,
            error: new TrackError("unavailable"),
          });
      });
      return () => {
        live = false;
      };
    }
    const finish = (result: {
      value?: GpxUploadPreview;
      error?: TrackError;
    }) => {
      if (!live) return;
      live = false;
      clearTimeout(timer);
      worker.terminate();
      setPreview({ file: selectedFile, title: name, ...result });
    };
    const timer = setTimeout(
      () => finish({ error: new TrackError("processingTimeout") }),
      10000,
    );
    worker.onmessage = ({ data }) =>
      finish(
        data.error
          ? { error: new TrackError(data.error.code, undefined, data.error) }
          : { value: data.preview },
      );
    worker.onerror = (event) => {
      event.preventDefault();
      finish({ error: new TrackError("unavailable") });
    };
    worker.postMessage({ file: selectedFile, title: name });
    // Activity hide, title/file replacement and unmount fence late replies and
    // terminate scanning, so only one preview worker can remain active.
    return () => {
      live = false;
      clearTimeout(timer);
      worker.terminate();
    };
  }, [selectedFile, name, previewRun]);
  function errorMessage(
    code: string,
    track: number | null = null,
    segment: number | null = null,
  ): string {
    const message =
      code === "invalidSegment" && segment !== null
        ? t("errors.invalidSegmentNumber", { segment })
        : t.has(`errors.${code}`)
          ? t(`errors.${code}`)
          : t("errors.unavailable");
    return track === null
      ? message
      : t("errors.trackNumber", { track, message });
  }
  function announce(
    code: string,
    segment: number | null = null,
    track: number | null = null,
  ) {
    setInvalidTrack(track);
    setInvalidSegment(segment);
    setError(code);
    // Repeated client validation can reuse the same message without a new effect.
    summary.current?.focus();
  }
  function addTag() {
    const value = draft.trim();
    if (
      !value ||
      trimmedCodePointLength(value) > TRACK_LIMITS.tagLength ||
      tags.length >= TRACK_LIMITS.tags
    ) {
      setTagError(t("tagInvalid"));
      return;
    }
    if (tags.some((tag) => tagKey(tag) === tagKey(value))) {
      setTagError(t("duplicate"));
      return;
    }
    setTags([...tags, value]);
    setTagStatus(t("tagAdded", { tag: value }));
    setDraft("");
    setTagError("");
    setErrors((old) => ({ ...old, tags: false }));
    tagInput.current?.focus();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attempt.canSubmit(!!currentPreview?.value, photosBusy)) return;
    const submittedPhotos = uncertain ? [] : photos.draft.submission();
    if (!submittedPhotos) return;
    let body: FormData | null;
    try {
      body = attempt.begin({
        file: file.current?.files?.[0],
        metadata: {
          name,
          description,
          activity,
          difficulty: Number(difficulty),
          tags,
          visibility,
        },
        photos: submittedPhotos,
      });
    } catch (cause) {
      if (cause instanceof TrackError) {
        const invalid: Partial<Record<FieldName, boolean>> = {};
        for (const field of Object.keys(cause.fieldErrors ?? {}) as FieldName[])
          invalid[field] = true;
        setErrors(invalid);
        announce(cause.code === "invalidMetadata" ? "check" : cause.code);
      } else announce("invalidMetadata");
      return;
    }
    if (!body) return;
    setAttemptState(attempt.state);
    setErrors({});
    setError("");
    let result: UploadAcknowledgement;
    try {
      const response = await fetch("/api/tracks", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(90000),
      });
      result = attempt.acknowledge(response.ok, await response.json(), ownerId);
    } catch {
      result = attempt.unavailable();
    } finally {
      setAttemptState(attempt.state);
    }
    if (result.kind === "success") {
      // Cache Components retains the page. Reset only after validated success.
      photos.draft.reset();
      setName("");
      setDescription("");
      setActivity(null);
      setDifficulty(null);
      setVisibility("private");
      setTags([]);
      setDraft("");
      setTagError("");
      setTagStatus("");
      setErrors({});
      setError("");
      if (file.current) file.current.value = "";
      setSelectedFile(null);
      setPreview(null);
      router.push(result.destination);
      return;
    }
    if (result.fields) setErrors(result.fields);
    announce(result.code, result.segment, result.track);
  }

  const props = (field: FieldName, extraDescribedBy?: string) => ({
    id: `track-${field}`,
    "aria-invalid": !!errors[field],
    "aria-describedby": [
      `track-${field}-hint`,
      extraDescribedBy,
      `track-${field}-error`,
    ]
      .filter(Boolean)
      .join(" "),
  });
  const fieldError = (field: FieldName) => (
    <FieldError id={`track-${field}-error`}>
      {errors[field] ? t("invalid") : null}
    </FieldError>
  );
  return (
    <form aria-label={t("title")} noValidate onSubmit={submit} className="mt-8">
      {error && (
        <Alert
          ref={summary}
          variant="destructive"
          tabIndex={-1}
          className="mb-6 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <AlertDescription>
            {error === "check"
              ? t("check")
              : errorMessage(error, invalidTrack, invalidSegment)}
            {(error === "unauthorized" || error === "emailUnconfirmed") && (
              <Link
                href="/settings"
                className="ml-2 inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground"
              >
                {t("settings")}
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}
      <fieldset disabled={!ready || !attempt.canEdit} className="min-w-0">
        <FieldGroup>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="track-name">{t("name")}</FieldLabel>
            <Input
              {...props("name", "track-name-counter")}
              name="name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              className="min-h-11"
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <FieldDescription id="track-name-hint" className="mt-0">
                {t("nameHint")}
              </FieldDescription>
              <InputCounter
                id="track-name-counter"
                count={trimmedCodePointLength(name)}
                max={TRACK_LIMITS.name}
                unit="characters"
              />
            </div>
            {fieldError("name")}
          </Field>
          <Field data-invalid={!!errors.description}>
            <FieldLabel htmlFor="track-description">
              {t("description")}
            </FieldLabel>
            <Textarea
              {...props("description", "track-description-counter")}
              name="description"
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <FieldDescription id="track-description-hint" className="mt-0">
                {t("descriptionHint")}
              </FieldDescription>
              <InputCounter
                id="track-description-counter"
                count={trimmedCodePointLength(description)}
                max={TRACK_LIMITS.description}
                unit="characters"
              />
            </div>
            {fieldError("description")}
          </Field>
          <Field data-invalid={!!errors.file}>
            <FieldLabel htmlFor="track-file">{t("file")}</FieldLabel>
            <Input
              {...props("file")}
              ref={file}
              name="file"
              type="file"
              accept=".gpx,application/gpx+xml"
              required
              onChange={() => {
                setError("");
                setSelectedFile(file.current?.files?.[0] ?? null);
              }}
              className="min-h-11 min-w-0 max-w-full file:mr-3"
            />
            <FieldDescription id="track-file-hint">
              {t("fileHint")}
            </FieldDescription>
            {fieldError("file")}
          </Field>
          {selectedFile && (
            <section
              aria-labelledby={previewHeadingId}
              className="space-y-3 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
            >
              <h2
                id={previewHeadingId}
                className="text-lg font-semibold tracking-tight text-balance"
              >
                {t("preview.title")}
              </h2>
              {currentPreview?.value ? (
                <>
                  <p role="status" className="text-sm font-medium tabular-nums">
                    {t("preview.count", {
                      count: currentPreview.value.trackCount,
                    })}
                  </p>
                  <ol
                    className="max-h-64 list-decimal space-y-1 overflow-auto break-words pl-6 text-sm tabular-nums"
                    tabIndex={0}
                    aria-label={t("preview.titles")}
                  >
                    {currentPreview.value.titles.map((title, index) => (
                      <li key={index}>{title}</li>
                    ))}
                  </ol>
                  <p className="text-sm">{t("preview.photos")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("preview.shared")}
                  </p>
                </>
              ) : currentPreview?.error ? (
                <>
                  <Alert variant="destructive">
                    <AlertDescription>
                      {errorMessage(
                        currentPreview.error.code,
                        currentPreview.error.track ?? null,
                        currentPreview.error.segment ?? null,
                      )}
                    </AlertDescription>
                  </Alert>
                  {["processingTimeout", "unavailable"].includes(
                    currentPreview.error.code,
                  ) && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => {
                        setPreview(null);
                        setPreviewRun((run) => run + 1);
                      }}
                    >
                      {t("preview.retry")}
                    </Button>
                  )}
                </>
              ) : (
                <div role="status" className="space-y-2.5">
                  <span className="sr-only">{t("preview.loading")}</span>
                  <Skeleton className="h-4 w-44" aria-hidden="true" />
                  <Skeleton
                    className="h-4 w-full max-w-sm"
                    aria-hidden="true"
                  />
                  <Skeleton className="h-4 w-3/4 max-w-xs" aria-hidden="true" />
                </div>
              )}
            </section>
          )}
          <Field data-invalid={!!errors.activity}>
            <FieldLabel id="track-activity-label">{t("activity")}</FieldLabel>
            <ActivityGrid
              value={activity}
              onValueChange={setActivity}
              disabled={!ready || !attempt.canEdit}
              invalid={!!errors.activity}
            />
            <FieldDescription id="track-activity-hint">
              {t("activityHint")}
            </FieldDescription>
            {fieldError("activity")}
          </Field>
          <Field data-invalid={!!errors.difficulty}>
            <FieldLabel id="track-difficulty-label">
              {t("difficulty")}
            </FieldLabel>
            <RadioGroup
              {...props("difficulty")}
              aria-labelledby="track-difficulty-label"
              aria-required="true"
              name="difficulty"
              value={difficulty}
              onValueChange={(value) => setDifficulty(String(value))}
              disabled={!ready || !attempt.canEdit}
              className="flex flex-wrap gap-3"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <FieldLabel
                  key={value}
                  className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input px-3 tabular-nums transition-[color,background-color,border-color,transform] duration-200 ease-out hover:bg-muted active:scale-[0.98] has-data-checked:border-primary has-data-checked:bg-accent has-data-checked:text-accent-foreground"
                >
                  <RadioGroupItem
                    value={String(value)}
                    aria-invalid={!!errors.difficulty}
                  />
                  {value}
                </FieldLabel>
              ))}
            </RadioGroup>
            <FieldDescription id="track-difficulty-hint">
              {t("difficultyHint")}
            </FieldDescription>
            {fieldError("difficulty")}
          </Field>
          <Field data-invalid={!!errors.tags || !!tagError}>
            <FieldLabel htmlFor="track-tags">{t("tags")}</FieldLabel>
            <div className="flex gap-2">
              <Input
                {...props(
                  "tags",
                  "track-tags-counter track-tags-draft-counter",
                )}
                aria-invalid={!!errors.tags || !!tagError}
                ref={tagInput}
                className="h-11"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setTagError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={addTag}
                className="min-h-11"
              >
                {t("add")}
              </Button>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <FieldDescription id="track-tags-hint" className="mt-0">
                {t("tagHint")}
              </FieldDescription>
              <span className="inline-flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <InputCounter
                  id="track-tags-counter"
                  count={tags.length}
                  max={TRACK_LIMITS.tags}
                  unit="tags"
                />
                <InputCounter
                  id="track-tags-draft-counter"
                  count={trimmedCodePointLength(draft)}
                  max={TRACK_LIMITS.tagLength}
                  unit="characters"
                />
              </span>
            </div>
            <FieldError id="track-tags-error" aria-live="polite">
              {tagError || (errors.tags ? t("tagInvalid") : null)}
            </FieldError>
            <p role="status" className="sr-only">
              {tagStatus}
            </p>
            {tags.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <li
                    key={tag}
                    className="inline-flex max-w-full items-center gap-1 rounded-md border border-border/40 bg-muted/60 pl-3 text-sm font-medium"
                  >
                    <span className="min-w-0 break-words">{tag}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11"
                      aria-label={t("remove", { tag })}
                      onClick={() => {
                        setTags(tags.filter((item) => item !== tag));
                        setTagStatus(t("tagRemoved", { tag }));
                        setTagError("");
                        tagInput.current?.focus();
                      }}
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Field>
          <Field>
            <FieldLabel id="track-visibility-label">
              {t("visibility")}
            </FieldLabel>
            <RadioGroup
              value={visibility}
              onValueChange={(value) => {
                if (value === "private" || value === "public")
                  setVisibility(value);
              }}
              aria-labelledby="track-visibility-label"
              aria-describedby="track-visibility-hint"
            >
              {(["private", "public"] as const).map((value) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 transition-colors duration-200 ease-out hover:bg-muted/60"
                >
                  <RadioGroupItem value={value} />
                  {t(value)}
                </label>
              ))}
            </RadioGroup>
            <FieldDescription id="track-visibility-hint">
              {t(visibility === "public" ? "publicWarning" : "privateHint")}
            </FieldDescription>
          </Field>
          <PhotoPicker disabled={pending || uncertain} photos={photos} />
        </FieldGroup>
      </fieldset>
      {uncertain && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {t("uncertain")}
        </p>
      )}
      <Tooltip>
        <TooltipTrigger
          disabled={!photosBusy || uncertain || pending}
          render={<span />}
          tabIndex={photosBusy && !uncertain && !pending ? 0 : -1}
          aria-label={
            photosBusy && !uncertain && !pending
              ? t("photosBlockingSubmit")
              : undefined
          }
          className="mt-6 inline-flex"
        >
          <Button
            type="submit"
            aria-busy={pending}
            disabled={
              !ready || !attempt.canSubmit(!!currentPreview?.value, photosBusy)
            }
            className="min-h-11"
          >
            {t("submit")}
          </Button>
        </TooltipTrigger>
        <TooltipContent role="tooltip">
          {t("photosBlockingSubmit")}
        </TooltipContent>
      </Tooltip>
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {pending ? t("pending") : ""}
      </p>
    </form>
  );
}
