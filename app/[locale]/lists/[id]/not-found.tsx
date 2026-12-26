import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { BookmarkSimpleIcon } from "@phosphor-icons/react/dist/ssr/BookmarkSimple";
import { NotFoundView } from "@/components/not-found-view";

export default async function ListNotFound() {
  const t = await getTranslations("Lists");
  const notFoundT = await getTranslations("NotFound");

  return (
    <NotFoundView
      icon={
        <BookmarkSimpleIcon size={28} aria-hidden="true" focusable="false" />
      }
      title={t("notFound")}
      primaryHref="/lists"
      primaryPrefetch={false}
      primaryLabel={
        <>
          <ArrowLeftIcon size={16} aria-hidden="true" focusable="false" />
          {t("title")}
        </>
      }
      secondaryHref="/tracks"
      secondaryLabel={notFoundT("explore")}
    />
  );
}
