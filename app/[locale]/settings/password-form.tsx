"use client";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Link } from "@/i18n/navigation";
import {
  validatePassword,
  type PasswordErrors,
} from "@/auth/settings-validation";
import type { PasswordActionState } from "@/auth/settings-action";
import { changePassword } from "./actions";
import type { SettingsLabels } from "./settings-labels";
import { PasswordInput } from "@/components/password-input";
import { NewPasswordInput } from "@/components/new-password-input";
import { passwordStrengthError } from "@/auth/password-strength";

const initial: PasswordActionState = { fieldErrors: {} };
export function PasswordForm({
  locale,
  labels,
  common,
}: {
  locale: string;
  labels: SettingsLabels["password"];
  common: SettingsLabels["common"];
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const snapshot = useRef<FormData | null>(null);
  const alert = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const checking = useRef(false);
  const [strengthUnavailable, setStrengthUnavailable] = useState(false);
  const [localErrors, setLocalErrors] = useState<PasswordErrors | null>(null);
  const [state, action, pending] = useActionState(
    async (previous: PasswordActionState, submitted: FormData) => {
      let result: PasswordActionState;
      try {
        result = await changePassword(locale, previous, submitted);
      } catch {
        result = { fieldErrors: {}, formError: "unavailable" };
      }
      for (const field of ["password", "passwordConfirmation"]) {
        const input = form.current?.elements.namedItem(field);
        if (input instanceof HTMLInputElement) input.value = "";
        submitted.delete(field);
      }
      setOpen(false);
      setLocalErrors(null);
      return result;
    },
    initial,
  );
  const errors = localErrors ?? state.fieldErrors;
  const formError = strengthUnavailable
    ? "unavailable"
    : localErrors === null
      ? state.formError
      : undefined;
  const hasErrors = !!formError || Object.keys(errors).length > 0;
  useEffect(() => {
    if (hasErrors && !open) alert.current?.focus();
  }, [state, localErrors, hasErrors, open]);
  const dismiss = () => {
    if (!pending) {
      snapshot.current = null;
      setOpen(false);
    }
  };
  return (
    <section className="border-b border-border py-7">
      <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight">
        {labels.title}
      </h2>
      <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
        {labels.description}
      </p>
      <form
        ref={form}
        aria-labelledby={`${id}-title`}
        aria-busy={pending}
        noValidate
        className="mt-5 space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending || open || checking.current) return;
          const submitted = new FormData(event.currentTarget);
          const parsed = validatePassword(submitted);
          setStrengthUnavailable(false);
          if (!parsed.ok) {
            setLocalErrors(parsed.errors);
            return;
          }
          checking.current = true;
          try {
            const error = await passwordStrengthError(parsed.input.password);
            setLocalErrors(error ? { password: error } : {});
            if (error) return;
          } catch {
            setStrengthUnavailable(true);
            return;
          } finally {
            checking.current = false;
          }
          if (parsed.ok) {
            snapshot.current = submitted;
            setOpen(true);
          }
        }}
      >
        {hasErrors && (
          <Alert ref={alert} role="alert" tabIndex={-1} variant="destructive">
            {formError ? common[formError] : common.check}
            {formError === "unauthorized" && (
              <>
                {" "}
                <Link
                  href="/"
                  className="underline underline-offset-4 transition-colors hover:text-destructive/80"
                >
                  {common.goHome}
                </Link>
              </>
            )}
          </Alert>
        )}
        <fieldset disabled={pending || open} className="space-y-5">
          {(["password", "passwordConfirmation"] as const).map((field) => {
            const FormInput =
              field === "password" ? NewPasswordInput : PasswordInput;
            return (
              <Field key={field}>
                <FieldLabel htmlFor={`${id}-${field}`}>
                  {labels[field]}
                </FieldLabel>
                <FormInput
                  {...(field === "password" ? { resetSignal: state } : {})}
                  id={`${id}-${field}`}
                  name={field}
                  autoComplete="new-password"
                  required
                  aria-invalid={!!errors[field] || undefined}
                  aria-describedby={`${id}-hint${errors[field] ? ` ${id}-${field}-error` : ""}`}
                />
                {errors[field] && (
                  <FieldError id={`${id}-${field}-error`}>
                    {errors[field] === "tooLong"
                      ? common.passwordTooLong
                      : common.errors[errors[field]]}
                  </FieldError>
                )}
              </Field>
            );
          })}
          <FieldDescription id={`${id}-hint`}>{labels.hint}</FieldDescription>
          <Button ref={trigger} type="submit" className="min-h-11">
            {labels.submit}
          </Button>
        </fieldset>
        <Alert
          role="status"
          variant={
            state.success && localErrors === null && !open && !pending
              ? "success"
              : "default"
          }
          className="empty:hidden"
        >
          {pending
            ? labels.pending
            : state.success && localErrors === null && !open
              ? labels.success
              : ""}
        </Alert>
      </form>
      <Dialog
        open={open}
        disablePointerDismissal={pending}
        onOpenChange={(open, details) => {
          if (open) return;
          if (pending) details.cancel();
          else dismiss();
        }}
      >
        <DialogContent
          aria-labelledby={`${id}-confirm-title`}
          aria-describedby={`${id}-confirm-description`}
          aria-busy={pending}
          closeButtonProps={{ disabled: pending }}
          initialFocus={cancel}
          finalFocus={trigger}
          className="block"
        >
          <DialogTitle
            id={`${id}-confirm-title`}
            className="pr-10 text-2xl font-semibold tracking-tight text-balance"
          >
            {labels.confirmTitle}
          </DialogTitle>
          <DialogDescription
            id={`${id}-confirm-description`}
            className="mt-3 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground"
          >
            {labels.confirmDescription}
          </DialogDescription>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              ref={cancel}
              disabled={pending}
              onClick={dismiss}
              variant="outline"
              className="min-h-11"
            >
              {common.cancel}
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={() => {
                const submitted = snapshot.current;
                if (pending || !submitted) return;
                snapshot.current = null;
                startTransition(() => action(submitted));
              }}
              className="min-h-11"
            >
              {pending ? labels.pending : labels.submit}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
