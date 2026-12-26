import { getTranslations } from "next-intl/server";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { MapTrifoldIcon } from "@phosphor-icons/react/dist/ssr/MapTrifold";
import { NotFoundView } from "@/components/not-found-view";

export default async function CollectionNotFound() {
  const t = await getTranslations("Explore");
  const notFoundT = await getTranslations("NotFound");

  return (
    <NotFoundView
      icon={<MapTrifoldIcon size={28} aria-hidden="true" focusable="false" />}
      title={t("notFound")}
      primaryHref="/tracks"
      primaryLabel={
        <>
          {t("title")}
          <ArrowUpRightIcon size={16} aria-hidden="true" focusable="false" />
        </>
      }
      secondaryHref="/"
      secondaryLabel={notFoundT("home")}
    />
  );
}
