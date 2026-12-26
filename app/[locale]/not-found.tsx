import { getTranslations } from "next-intl/server";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { NotFoundView } from "@/components/not-found-view";

export default async function NotFound() {
  const t = await getTranslations("NotFound");

  return (
    <NotFoundView
      icon={<CompassIcon size={28} aria-hidden="true" focusable="false" />}
      title={t("title")}
      description={t("description")}
      primaryHref="/tracks"
      primaryLabel={
        <>
          {t("explore")}
          <ArrowUpRightIcon size={16} aria-hidden="true" focusable="false" />
        </>
      }
      secondaryHref="/"
      secondaryLabel={t("home")}
    />
  );
}
