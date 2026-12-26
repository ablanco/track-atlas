"use client";
import {
  usePhotoDrafts,
  type PhotoDraftController,
} from "@/components/use-photo-drafts";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefCallback,
} from "react";
import { toast } from "@/components/ui/toast";
import { ShareNetworkIcon } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { PhotoPicker, type PhotoDraft } from "@/components/photo-picker";
import { PhotoGallery } from "@/components/photo-gallery";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  activityTypes,
  TRACK_LIMITS,
  tagKey,
  TrackError,
  trimmedCodePointLength,
  validateTrackEditInput,
  type TrackInput,
  type TrackFieldErrors,
} from "@/tracks/validation";
import { InputCounter } from "@/components/input-counter";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ActivityIcon } from "@/components/activity-icon";
import { ExploreEntryHint } from "@/components/explore-entry-hint";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { useUnsavedChanges } from "./use-unsaved-changes";

type Field = keyof TrackInput;
type Editor = {
  id: string;
  photos: PhotoDraftController;
  savedPhotos: PhotoDraft[];
  saved: TrackInput;
  draft: TrackInput;
  editing: boolean;
  pending: boolean;
  photosBusy: boolean;
  canEdit: boolean;
  errors: TrackFieldErrors;
  tagDraft: string;
  setTagDraft: (value: string) => void;
  change: <K extends Field>(key: K, value: TrackInput[K]) => void;
  start: () => void;
  cancel: () => void;
  showDelete: () => void;
  formId: string;
  bindEditButton: RefCallback<HTMLButtonElement>;
  bindCancelButton: RefCallback<HTMLButtonElement>;
};
const Context = createContext<Editor | null>(null);
function useEditor() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing track editor");
  return value;
}

export function TrackEditor({
  id,
  initial,
  initialPhotos,
  canEdit,
  collectionHref,
  children,
}: {
  id: string;
  initialPhotos: PhotoDraft[];
  initial: TrackInput;
  canEdit: boolean;
  collectionHref: string;
  children: ReactNode;
}) {
  const t = useTranslations("Tracks");
  const router = useRouter();
  const formId = useId();
  const photos = usePhotoDrafts(initialPhotos, id);
  const photosBusy = !photos.ready;
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [errors, setErrors] = useState<TrackFieldErrors>({});
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const busy = useRef(false);
  const alert = useRef<HTMLDivElement>(null);
  const focusEdit = useRef(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const dirty =
    editing &&
    (photos.dirty ||
      JSON.stringify(draft) !== JSON.stringify(saved) ||
      !!tagDraft.trim());
  const discard = useCallback(() => {
    photos.draft.reset();
    setDiscardOpen(false);
    setEditing(false);
    setTagDraft("");
    setErrors({});
    setMessage("");
  }, [photos.draft]);
  const allowNavigation = useUnsavedChanges(dirty, t("edit.discard"), discard);
  useEffect(() => {
    if (message) alert.current?.focus();
  }, [message, errors]);
  function fail(error: unknown) {
    setSuccess(false);
    if (error instanceof TrackError && error.fieldErrors) {
      setErrors(error.fieldErrors);
      setMessage(t("check"));
    } else {
      const code = error instanceof TrackError ? error.code : "unavailable";
      setMessage(
        t(
          code === "unauthorized"
            ? "edit.unauthorized"
            : code === "notFound"
              ? "notFoundHint"
              : "errors.unavailable",
        ),
      );
    }
    alert.current?.focus();
  }
  async function mutate(remove: boolean) {
    if (busy.current || photosBusy || !editing || !canEdit) return;
    const submittedPhotos = photos.draft.submission();
    if (!remove && !submittedPhotos) return;
    let input: TrackInput | undefined;
    if (!remove) {
      try {
        input = validateTrackEditInput({
          ...draft,
          tags: tagDraft.trim() ? [...draft.tags, tagDraft.trim()] : draft.tags,
        });
      } catch (error) {
        fail(error);
        return;
      }
    }
    busy.current = true;
    setPending(true);
    setMessage("");
    setErrors({});
    try {
      const response = await fetch(`/api/tracks/${id}`, {
        method: remove ? "DELETE" : "PATCH",
        headers: remove ? undefined : { "Content-Type": "application/json" },
        body: remove
          ? undefined
          : JSON.stringify({ ...input, photos: submittedPhotos }),
      });
      if (!response.ok) {
        const value = await response.json();
        throw new TrackError(value.error, value.fieldErrors);
      }
      allowNavigation();
      if (remove) {
        setDeleteOpen(false);
        discard();
        router.replace(collectionHref);
        router.refresh();
      } else {
        const value = validateTrackEditInput(await response.json());
        photos.draft.reset(submittedPhotos!);
        setSaved(value);
        setDraft(value);
        setTagDraft("");
        setEditing(false);
        setSuccess(true);
        focusEdit.current = true;
        startRefresh(() => router.refresh());
      }
    } catch (error) {
      fail(error);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  const editRefCallback = useCallback((button: HTMLButtonElement | null) => {
    editButtonRef.current = button;
    if (button && focusEdit.current && !button.disabled) {
      button.focus();
      focusEdit.current = false;
    }
  }, []);
  const cancelRefCallback = useCallback((button: HTMLButtonElement | null) => {
    cancelRef.current = button;
  }, []);
  const value: Editor = {
    id,
    photos,
    savedPhotos: initialPhotos,
    saved,
    draft,
    editing,
    pending: pending || refreshing,
    photosBusy,
    canEdit,
    errors,
    tagDraft,
    setTagDraft,
    formId,
    bindEditButton: editRefCallback,
    bindCancelButton: cancelRefCallback,
    change: (key, value) => {
      setDraft((old) => ({ ...old, [key]: value }));
      setErrors((old) => ({ ...old, [key]: undefined }));
    },
    start: () => {
      photos.draft.reset(initialPhotos);
      setSaved(initial);
      setDraft(initial);
      setEditing(true);
      setSuccess(false);
      setMessage("");
      setErrors({});
    },
    cancel: () => {
      if (!dirty) {
        allowNavigation();
        discard();
        focusEdit.current = true;
      } else {
        setDiscardOpen(true);
      }
    },
    showDelete: () => {
      setMessage("");
      setDeleteOpen(true);
    },
  };
  return (
    <Context.Provider value={value}>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          void mutate(false);
        }}
        noValidate
      />
      <div className="space-y-3">
        {message && (
          <Alert
            ref={alert}
            tabIndex={-1}
            variant="destructive"
            className="outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {success && (
          <p role="status" className="text-sm text-muted-foreground">
            {t("edit.saved")}
          </p>
        )}
        {children}
      </div>
      <Dialog
        open={discardOpen}
        onOpenChange={(open) => {
          if (!pending) setDiscardOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={!pending}
          initialFocus={(type) =>
            type === "touch" ? false : keepEditingRef.current
          }
          finalFocus={() => cancelRef.current ?? editButtonRef.current ?? false}
        >
          <DialogHeader>
            <DialogTitle>{t("edit.discard")}</DialogTitle>
            <DialogDescription>
              {t("edit.discardDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              ref={keepEditingRef}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setDiscardOpen(false)}
              className="min-h-11"
            >
              {t("edit.keepEditing")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                allowNavigation();
                focusEdit.current = true;
                discard();
              }}
              className="min-h-11"
            >
              {t("edit.discardConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!pending) setDeleteOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={!pending}
          initialFocus={(type) =>
            type === "touch"
              ? false
              : document.querySelector<HTMLElement>("[data-delete-cancel]")
          }
        >
          <DialogTitle>
            {t("edit.deleteTitle", { name: saved.name })}
          </DialogTitle>
          <DialogDescription>{t("edit.deleteDescription")}</DialogDescription>
          {deleteOpen && message && (
            <Alert variant="destructive">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              data-delete-cancel
              onClick={() => setDeleteOpen(false)}
              className="min-h-11"
            >
              {t("edit.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => void mutate(true)}
              className="min-h-11"
            >
              {t(pending ? "edit.deleting" : "edit.deletePermanently")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Context.Provider>
  );
}

export function TrackEditControls() {
  const e = useEditor();
  const t = useTranslations("Tracks");
  const { bindCancelButton, bindEditButton } = e;
  const cancelButtonRef = useCallback(
    (button: HTMLButtonElement | null) => bindCancelButton(button),
    [bindCancelButton],
  );
  const editButtonRef = useCallback(
    (button: HTMLButtonElement | null) => bindEditButton(button),
    [bindEditButton],
  );
  if (!e.canEdit) return null;
  return (
    <div className="flex flex-col gap-2">
      {e.editing ? (
        <>
          <Tooltip key="save">
            <TooltipTrigger
              disabled={!e.photosBusy || e.pending}
              render={<span />}
              tabIndex={e.photosBusy && !e.pending ? 0 : -1}
              aria-label={
                e.photosBusy && !e.pending
                  ? t("photosBlockingSubmit")
                  : undefined
              }
              className="inline-flex w-full"
            >
              <Button
                type="submit"
                form={e.formId}
                disabled={e.pending || e.photosBusy}
                className="min-h-11 w-full justify-start text-left"
              >
                {t(e.pending ? "edit.saving" : "edit.save")}
              </Button>
            </TooltipTrigger>
            <TooltipContent role="tooltip">
              {t("photosBlockingSubmit")}
            </TooltipContent>
          </Tooltip>
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="outline"
            disabled={e.pending}
            onClick={e.cancel}
            className="min-h-11 w-full justify-start text-left"
          >
            {t("edit.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={e.pending}
            onClick={e.showDelete}
            className="min-h-11 w-full justify-start text-left"
          >
            <TrashIcon aria-hidden="true" />
            {t("edit.delete")}
          </Button>
        </>
      ) : (
        <Button
          key="edit"
          ref={editButtonRef}
          type="button"
          variant="outline"
          disabled={e.pending}
          onClick={e.start}
          className="min-h-11 w-full justify-start text-left"
        >
          <PencilSimpleIcon aria-hidden="true" />
          {t("edit.start")}
        </Button>
      )}
    </div>
  );
}

export function TrackPhotosSection() {
  const e = useEditor();
  if (!e.editing) return <PhotoGallery trackId={e.id} photos={e.savedPhotos} />;
  return <PhotoPicker disabled={e.pending} photos={e.photos} />;
}

export function TrackTagsSection() {
  const e = useEditor();
  const t = useTranslations("Tracks");
  const headingId = useId();
  if (!e.editing && e.saved.tags.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2
        id={headingId}
        className="text-xl font-semibold tracking-tight text-balance"
      >
        {t("tags")}
      </h2>
      <TrackEditField field="tags" />
    </section>
  );
}

export function TrackActivity() {
  const { saved } = useEditor();
  const t = useTranslations("Tracks");
  return (
    <ExploreEntryHint label={t(`activities.${saved.activity}`)} size="lg">
      <ActivityIcon activity={saved.activity} size="lg" />
    </ExploreEntryHint>
  );
}
export function TrackEditField({ field }: { field: Field }) {
  const e = useEditor();
  const t = useTranslations("Tracks");
  const id = `${e.formId}-${field}`;
  if (!e.editing) {
    switch (field) {
      case "activity":
        return t(`activities.${e.saved.activity}`);
      case "difficulty":
        return `${e.saved.difficulty} / 5`;
      case "visibility":
        return t(e.saved.visibility);
      case "tags":
        return (
          <ul className="flex flex-wrap gap-2">
            {e.saved.tags.map((tag) => (
              <li
                className="max-w-full rounded-md border border-border/40 bg-muted/60 px-3 py-1.5 text-sm font-medium break-words"
                key={tag}
              >
                {tag}
              </li>
            ))}
          </ul>
        );
      default:
        return e.saved[field];
    }
  }
  const counterIds =
    field === "name" || field === "description"
      ? `${id}-counter`
      : field === "tags"
        ? `${id}-counter ${id}-draft-counter`
        : "";
  const props = {
    id,
    form: e.formId,
    disabled: e.pending,
    "aria-invalid": !!e.errors[field],
    "aria-describedby": [`${id}-hint`, counterIds, `${id}-error`]
      .filter(Boolean)
      .join(" "),
  };
  const label = t(field);
  const selectOptions =
    field === "activity"
      ? activityTypes.map((activity) => ({
          value: activity,
          label: t(`activities.${activity}`),
        }))
      : field === "difficulty"
        ? ([1, 2, 3, 4, 5] as const).map((level) => ({
            value: String(level),
            label: String(level),
          }))
        : field === "visibility"
          ? (["private", "public"] as const).map((visibility) => ({
              value: visibility,
              label: t(visibility),
            }))
          : [];
  const Wrapper = field === "name" ? "span" : "div";
  return (
    <Wrapper className="block space-y-2 text-base font-normal tracking-normal">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {field === "name" ? (
        <Input
          {...props}
          autoFocus
          value={e.draft.name}
          required
          onChange={(event) => e.change("name", event.target.value)}
          className="min-h-11"
        />
      ) : field === "description" ? (
        <Textarea
          {...props}
          value={e.draft.description}
          required
          rows={5}
          onChange={(event) => e.change("description", event.target.value)}
        />
      ) : field === "tags" ? (
        <TagsInput id={id} />
      ) : (
        <Select
          value={String(e.draft[field])}
          disabled={e.pending}
          items={selectOptions}
          onValueChange={(value) => {
            if (value == null) return;
            if (field === "difficulty") e.change(field, Number(value));
            else if (field === "activity")
              e.change(field, value as TrackInput["activity"]);
            else e.change(field, value as TrackInput["visibility"]);
          }}
        >
          <SelectTrigger
            id={id}
            aria-label={label}
            aria-invalid={!!e.errors[field]}
            aria-describedby={`${id}-hint ${id}-error`}
            className="min-h-11 w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {selectOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span id={`${id}-hint`} className="text-sm text-muted-foreground">
          {field === "visibility"
            ? t(
                e.draft.visibility === "public"
                  ? "publicWarning"
                  : "edit.privateWarning",
              )
            : t(field === "tags" ? "tagHint" : `${field}Hint`)}
        </span>
        {field === "name" && (
          <InputCounter
            id={`${id}-counter`}
            count={trimmedCodePointLength(e.draft.name)}
            max={TRACK_LIMITS.name}
            unit="characters"
          />
        )}
        {field === "description" && (
          <InputCounter
            id={`${id}-counter`}
            count={trimmedCodePointLength(e.draft.description)}
            max={TRACK_LIMITS.description}
            unit="characters"
          />
        )}
        {field === "tags" && (
          <span className="inline-flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <InputCounter
              id={`${id}-counter`}
              count={e.draft.tags.length}
              max={TRACK_LIMITS.tags}
              unit="tags"
            />
            <InputCounter
              id={`${id}-draft-counter`}
              count={trimmedCodePointLength(e.tagDraft)}
              max={TRACK_LIMITS.tagLength}
              unit="characters"
            />
          </span>
        )}
      </span>
      <span id={`${id}-error`} className="block text-sm text-destructive">
        {e.errors[field]
          ? t(field === "tags" ? "tagInvalid" : "invalid")
          : null}
      </span>
    </Wrapper>
  );
}
function TagsInput({ id }: { id: string }) {
  const e = useEditor();
  const t = useTranslations("Tracks");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  function add() {
    const label = e.tagDraft.trim();
    if (
      !label ||
      trimmedCodePointLength(label) > TRACK_LIMITS.tagLength ||
      e.draft.tags.length >= TRACK_LIMITS.tags
    ) {
      setError(t("tagInvalid"));
      return;
    }
    if (e.draft.tags.some((tag) => tagKey(tag) === tagKey(label))) {
      setError(t("duplicate"));
      return;
    }
    e.change("tags", [...e.draft.tags, label]);
    e.setTagDraft("");
    setError("");
    input.current?.focus();
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          ref={input}
          id={id}
          value={e.tagDraft}
          disabled={e.pending}
          aria-invalid={!!error || !!e.errors.tags}
          aria-describedby={`${id}-hint ${id}-counter ${id}-draft-counter ${id}-error ${id}-draft-error`}
          onChange={(event) => {
            e.setTagDraft(event.target.value);
            setError("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
          }}
          className="min-h-11"
        />
        <Button
          type="button"
          variant="outline"
          disabled={e.pending}
          onClick={add}
          className="min-h-11"
        >
          {t("add")}
        </Button>
      </div>
      <p
        id={`${id}-draft-error`}
        role="status"
        className="text-sm text-destructive"
      >
        {error}
      </p>
      {e.draft.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {e.draft.tags.map((tag) => (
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
                disabled={e.pending}
                aria-label={t("remove", { tag })}
                onClick={() =>
                  e.change(
                    "tags",
                    e.draft.tags.filter((value) => value !== tag),
                  )
                }
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TrackShare({ url }: { url: string }) {
  const { saved } = useEditor();
  const t = useTranslations("Tracks.share");
  const busy = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [manual, setManual] = useState(false);
  if (saved.visibility !== "public") return null;
  async function share() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const payload = { title: saved.name, url };
      if (
        typeof navigator.share === "function" &&
        (typeof navigator.canShare !== "function" ||
          navigator.canShare(payload))
      ) {
        await navigator.share(payload);
      } else {
        try {
          await navigator.clipboard.writeText(url);
          toast.add({ title: t("copied"), type: "success" });
        } catch {
          setManual(true);
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        toast.add({ title: t("error"), type: "error" });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void share()}
        className="h-auto min-h-11 w-full justify-start whitespace-normal py-2 text-left"
      >
        <ShareNetworkIcon aria-hidden="true" />
        {t("action")}
      </Button>
      <Dialog open={manual} onOpenChange={setManual}>
        <DialogContent
          initialFocus={() => {
            input.current?.select();
            return input.current;
          }}
          finalFocus={trigger}
        >
          <DialogTitle>{t("manualTitle")}</DialogTitle>
          <DialogDescription>{t("manualHint")}</DialogDescription>
          <label className="space-y-2">
            <span>{t("link")}</span>
            <Input
              ref={input}
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="min-h-11"
            />
          </label>
        </DialogContent>
      </Dialog>
    </>
  );
}
