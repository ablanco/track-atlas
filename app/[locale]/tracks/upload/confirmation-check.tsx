"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { checkUploadConfirmation } from "./confirmation-action";

export function ConfirmationCheck() {
  const t = useTranslations("Tracks");
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      className="min-h-11"
      onClick={() => {
        startTransition(async () => {
          try {
            const result = await checkUploadConfirmation();
            if (result !== "confirmed") {
              toast.add({
                title:
                  result === "unconfirmed"
                    ? t("stillUnconfirmed")
                    : t(`errors.${result}`),
                type: result === "unconfirmed" ? "info" : "error",
              });
            }
          } catch {
            toast.add({ title: t("errors.unavailable"), type: "error" });
          }
        });
      }}
    >
      {t("checkConfirmation")}
    </Button>
  );
}
