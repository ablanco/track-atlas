import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function RenewalMain({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-2xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {title}
      </h1>
      {children}
    </main>
  );
}

export function RenewalUnavailable({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <RenewalMain title={title}>
      <Alert variant="destructive" className="mt-7">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </RenewalMain>
  );
}
