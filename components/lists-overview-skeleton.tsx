import { Skeleton } from "@/components/ui/skeleton";

export function ListsOverviewSkeleton({
  label,
  withForm = false,
}: {
  label: string;
  withForm?: boolean;
}) {
  return (
    <div role="status" className={withForm ? "space-y-6" : undefined}>
      <span className="sr-only">{label}</span>
      {withForm && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <div className="flex gap-2">
            <Skeleton className="h-9 flex-1 max-sm:h-11" />
            <Skeleton className="h-9 w-28 max-sm:h-11" />
          </div>
        </div>
      )}
      <div className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-24" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-8 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
