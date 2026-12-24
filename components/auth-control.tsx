"use client";

import {
  useActionState,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { logout, retryAuth } from "@/app/[locale]/auth-actions";
import { LoginForm, type LoginLabels } from "./login-form";
import type { LogoutActionState } from "@/auth/logout-action";
import { UserMenu } from "./user-menu";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PasswordRecoveryForm } from "./password-recovery-form";
import { SignInIcon } from "@phosphor-icons/react/dist/csr/SignIn";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

export type AuthLabels = {
  login: string;
  logout: string;
  settings: string;
  uploadTrack: string;
  myTracks: string;
  myLists?: string;
  following?: string;
  administration?: string;
  loggingOut: string;
  unavailable: string;
  retry: string;
  form: LoginLabels;
};
const initialLogout: LogoutActionState = {};
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function LoginModal({
  locale,
  labels,
  onClose,
  onSubmit,
  initialView = "login",
  onSuccess,
  uploadIntent = false,
}: {
  locale: string;
  labels: AuthLabels;
  onClose(): void;
  onSubmit(): void;
  initialView?: "login" | "recovery";
  onSuccess?(): void;
  uploadIntent?: boolean;
}) {
  const id = useId();
  const popup = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(initialView),
    [email, setEmail] = useState("");
  const dismiss = onClose;
  const onPendingChange = useCallback((value: boolean) => {
    setBusy(value);
  }, []);
  return (
    <Dialog
      open
      disablePointerDismissal={busy}
      onOpenChange={(open, details) => {
        if (open) return;
        if (busy) details.cancel();
        else dismiss();
      }}
    >
      <DialogContent
        ref={popup}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        aria-busy={busy}
        closeButtonProps={{ disabled: busy }}
        initialFocus={() =>
          popup.current?.querySelector<HTMLInputElement>(
            'input[name="email"]',
          ) ?? true
        }
        className="block"
      >
        {view === "recovery" ? (
          <PasswordRecoveryForm
            locale={locale}
            email={email}
            titleId={`${id}-title`}
            descriptionId={`${id}-description`}
            onPendingChange={onPendingChange}
            onBack={(value) => {
              setEmail(value);
              setView("login");
            }}
          />
        ) : (
          <LoginForm
            key="login"
            locale={locale}
            labels={labels.form}
            titleId={`${id}-title`}
            descriptionId={`${id}-description`}
            initialEmail={email}
            onForgotPassword={(value) => {
              setEmail(value);
              setView("recovery");
            }}
            onPendingChange={onPendingChange}
            onSuccess={onSuccess ?? dismiss}
            uploadIntent={uploadIntent}
            onNavigate={dismiss}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type AuthControlProps = {
  status: "guest" | "authenticated" | "unavailable";
  userName: string;
  userId?: string;
  admin?: boolean;
  avatarFileId?: string | null;
  locale: string;
  labels: AuthLabels;
  compactGuestOnMobile?: boolean;
};

export function AuthControl(props: AuthControlProps) {
  const pathname = usePathname();
  return <AuthControlState key={pathname} pathname={pathname} {...props} />;
}

function AuthControlState({
  pathname,
  status,
  userName,
  userId,
  avatarFileId,
  admin,
  locale,
  labels,
  compactGuestOnMobile = false,
}: AuthControlProps & { pathname: string }) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [open, setOpen] = useState(false);
  const [previousStatus, setPreviousStatus] = useState(status);
  const [logoutState, logoutAction, loggingOut] = useActionState(
    logout,
    initialLogout,
  );
  const [retrying, startRetry] = useTransition();
  const trigger = useRef<HTMLButtonElement>(null);
  const lastStatus = useRef(status);
  const scroll = useRef<{ x: number; y: number } | null>(null);
  const rememberScroll = useCallback(() => {
    scroll.current = { x: window.scrollX, y: window.scrollY };
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  if (status !== previousStatus) {
    setPreviousStatus(status);
    setOpen(false);
  }
  useLayoutEffect(() => {
    if (status !== lastStatus.current) {
      trigger.current?.focus({ preventScroll: true });
      // The refreshed CTA/header can change document geometry. Restore the
      // submitted position after layout rather than relying on scroll anchoring.
      if (scroll.current) window.scrollTo(scroll.current.x, scroll.current.y);
      scroll.current = null;
    }
    lastStatus.current = status;
  }, [status]);

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const itemClass = (active: boolean) =>
    active
      ? "min-h-11 bg-accent/60 font-medium text-accent-foreground"
      : "min-h-11";

  if (status === "unavailable")
    return (
      <div className="flex max-w-60 items-center gap-2 text-xs text-current/85">
        <span role="status">{labels.unavailable}</span>
        <Button
          type="button"
          variant="link"
          disabled={retrying}
          onClick={() => startRetry(() => retryAuth())}
          className="min-h-11 px-0 text-current underline"
        >
          {labels.retry}
        </Button>
      </div>
    );
  return (
    <div className="min-w-0 max-w-full">
      {status === "authenticated" ? (
        <>
          <UserMenu
            name={userName}
            avatarFileId={avatarFileId}
            disabled={!ready || loggingOut}
            trigger={trigger}
          >
            {admin && labels.administration && (
              <DropdownMenuItem
                render={
                  <Link
                    href="/admin"
                    prefetch={false}
                    aria-current={isRouteActive("/admin") ? "page" : undefined}
                  />
                }
                className={itemClass(isRouteActive("/admin"))}
              >
                {labels.administration}
              </DropdownMenuItem>
            )}
            {userId && (
              <DropdownMenuItem
                render={
                  <Link
                    href={`/users/${userId}/tracks`}
                    prefetch={false}
                    aria-current={
                      isRouteActive(`/users/${userId}/tracks`)
                        ? "page"
                        : undefined
                    }
                  />
                }
                className={itemClass(isRouteActive(`/users/${userId}/tracks`))}
              >
                {labels.myTracks}
              </DropdownMenuItem>
            )}
            {labels.following && (
              <DropdownMenuItem
                render={
                  <Link
                    href="/following"
                    prefetch={false}
                    aria-current={
                      isRouteActive("/following") ? "page" : undefined
                    }
                  />
                }
                className={itemClass(isRouteActive("/following"))}
              >
                {labels.following}
              </DropdownMenuItem>
            )}
            {labels.myLists && (
              <DropdownMenuItem
                render={
                  <Link
                    href="/lists"
                    prefetch={false}
                    aria-current={isRouteActive("/lists") ? "page" : undefined}
                  />
                }
                className={itemClass(isRouteActive("/lists"))}
              >
                {labels.myLists}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              render={
                <Link
                  href="/tracks/upload"
                  aria-current={
                    isRouteActive("/tracks/upload") ? "page" : undefined
                  }
                />
              }
              className={itemClass(isRouteActive("/tracks/upload"))}
            >
              {labels.uploadTrack}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={
                <Link
                  href="/settings"
                  aria-current={isRouteActive("/settings") ? "page" : undefined}
                />
              }
              className={itemClass(isRouteActive("/settings"))}
            >
              {labels.settings}
            </DropdownMenuItem>
            <form
              role="none"
              action={logoutAction}
              onSubmitCapture={rememberScroll}
            >
              <DropdownMenuItem
                nativeButton
                render={<button type="submit" />}
                closeOnClick={false}
                disabled={loggingOut}
                className="min-h-11 w-full"
              >
                {loggingOut ? labels.loggingOut : labels.logout}
              </DropdownMenuItem>
            </form>
          </UserMenu>
          <span role="status" className="sr-only">
            {loggingOut ? labels.loggingOut : ""}
          </span>
          {logoutState.formError && (
            <p role="alert" className="mt-2 max-w-60 text-xs">
              {labels.unavailable}
            </p>
          )}
        </>
      ) : (
        <Button
          ref={trigger}
          type="button"
          variant={compactGuestOnMobile ? "ghost" : "default"}
          disabled={!ready}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className={
            compactGuestOnMobile
              ? "min-h-11 text-inherit focus-visible:bg-muted focus-visible:text-foreground dark:hover:bg-muted! max-sm:size-11 max-sm:p-0"
              : "min-h-11"
          }
        >
          {compactGuestOnMobile ? (
            <>
              <SignInIcon
                aria-hidden="true"
                className="size-4 shrink-0 sm:hidden"
              />
              <span className="sr-only sm:not-sr-only">{labels.login}</span>
            </>
          ) : (
            labels.login
          )}
        </Button>
      )}
      {open && status === "guest" && (
        <LoginModal
          locale={locale}
          labels={labels}
          onClose={close}
          onSubmit={rememberScroll}
        />
      )}
    </div>
  );
}
