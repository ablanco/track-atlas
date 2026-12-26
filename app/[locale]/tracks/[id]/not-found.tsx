import { getTranslations } from "next-intl/server";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { NotFoundView } from "@/components/not-found-view";

export default async function TrackNotFound() {
  const t = await getTranslations("Tracks");
  const nav = await getTranslations("Navigation");

  return (
    <NotFoundView
      icon={<CompassIcon size={28} aria-hidden="true" focusable="false" />}
      title={t("notFound")}
      description={t("notFoundHint")}
      primaryHref="/tracks"
      primaryLabel={
        <>
          {nav("explore")}
          <ArrowUpRightIcon size={16} aria-hidden="true" focusable="false" />
        </>
      }
      secondaryHref="/tracks/upload"
      secondaryLabel={t("title")}
    />
  );
}
