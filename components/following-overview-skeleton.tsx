import { Skeleton } from "@/components/ui/skeleton";

export function FollowingOverviewSkeleton({
  label,
  withIntro = false,
}: {
  label: string;
  withIntro?: boolean;
}) {
  return (
    <div role="status" className={withIntro ? "space-y-5" : undefined}>
      <span className="sr-only">{label}</span>
      {withIntro && <Skeleton className="h-5 w-3/4 max-w-md" />}
      <div className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-5 w-40" />
            </div>
            <Skeleton className="h-9 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
