import { notFound } from "next/navigation";

// Catch-all 404 throws before streaming to preserve HTTP 404; opt out of
// implicit `instant` validation like Next.js does for `/_not-found`.
export const instant = false;

export default function CatchAllPage() {
  notFound();
}
