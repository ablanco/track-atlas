"use client";

import { Component, Suspense, lazy, type ReactNode } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import type { TrackChart } from "./track-charts-renderer";

const TrackChartsRenderer = lazy(() =>
  import("./track-charts-renderer").then((module) => ({
    default: module.TrackChartsRenderer,
  })),
);

export function ChartsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="min-w-0 space-y-8">
      <span className="sr-only">{label}</span>
      {[0, 1].map((item) => (
        <div key={item} className="space-y-3" aria-hidden="true">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

class ChartErrorBoundary extends Component<
  { children: ReactNode; failure: string; retry: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed)
      return (
        <Alert variant="destructive">
          <WarningCircleIcon aria-hidden="true" />
          <AlertDescription className="space-y-3 [&_p:not(:last-child)]:mb-0">
            <p className="max-w-prose text-pretty">{this.props.failure}</p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => window.location.reload()}
            >
              {this.props.retry}
            </Button>
          </AlertDescription>
        </Alert>
      );
    return this.props.children;
  }
}

export function TrackCharts({
  charts,
  locale,
  failure,
  retry,
  loading,
}: {
  charts: TrackChart[];
  locale: string;
  failure: string;
  retry: string;
  loading: string;
}) {
  return (
    <ChartErrorBoundary failure={failure} retry={retry}>
      <Suspense fallback={<ChartsSkeleton label={loading} />}>
        <TrackChartsRenderer charts={charts} locale={locale} />
      </Suspense>
    </ChartErrorBoundary>
  );
}
