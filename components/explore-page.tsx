import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/auth/session";
import { getDb } from "@/db";
import { getExploreResults } from "@/tracks/explore";
import { parseExploreFilters } from "@/tracks/explore-query";
import { trackIdPattern } from "@/tracks/validation";
import { getAuthLabels } from "./auth-labels";
import { TrackExplorer } from "./track-explorer";
import { Skeleton } from "./ui/skeleton";

export function ExploreShellSkeleton({ label }: { label: string }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div role="status" className="flex min-h-0 flex-1 flex-col">
        <span className="sr-only">{label}</span>
        <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
          <Skeleton className="h-9 max-w-xs flex-1 max-sm:h-11" />
          <Skeleton className="h-9 w-24 max-sm:h-11" />
          <Skeleton className="hidden h-9 w-24 sm:block" />
          <Skeleton className="hidden h-9 w-28 md:block" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="hidden lg:flex lg:w-96 lg:shrink-0 lg:flex-col lg:border-r">
            <div className="divide-y divide-border">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-start gap-3 px-4 py-3">
                  <Skeleton className="mt-0.5 h-10 w-1.5 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3.5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative min-h-[50dvh] flex-1 bg-muted/30 p-3 lg:min-h-0">
            <Skeleton className="h-24 w-44 rounded-lg" />
            <div className="absolute top-3 right-3 flex flex-col gap-1.5">
              <Skeleton className="size-11 rounded-md" />
              <Skeleton className="size-11 rounded-md" />
              <Skeleton className="size-11 rounded-md" />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Session-dependent route output stays behind the page's Suspense boundary. */
export async function ExplorePageContent({
  params,
}: {
  params?: Promise<{ id: string }>;
}) {
  await connection();
  const ownerId = params ? (await params).id : undefined;
  if (ownerId !== undefined && !trackIdPattern.test(ownerId)) notFound();
  let identity = "guest";
  try {
    identity = (await getCurrentUser())?.userId ?? "guest";
  } catch {
    // The HTTP request renders its own unavailable/retry state.
    identity = "unavailable";
  }
  if (ownerId) {
    let exists = true;
    try {
      exists =
        (await getExploreResults({
          db: getDb(),
          token: (await cookies()).get(SESSION_COOKIE_NAME)?.value,
          ownerId,
          filters: parseExploreFilters(new URLSearchParams()),
        })) !== null;
    } catch {
      // Do not turn a temporary service failure into a missing collection.
    }
    if (!exists) notFound();
  }
  // A login/logout refresh remounts the client and discards private snapshots.
  return (
    <TrackExplorer
      key={`${ownerId ?? "public"}:${identity}:${randomUUID()}`}
      ownerId={ownerId}
      authLabels={await getAuthLabels()}
    />
  );
}
