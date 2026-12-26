import { Skeleton } from '@client/src/components/ui/skeleton';

const FIELD_LINES = [0, 1, 2];

export const MetricCardSkeleton = () => (
  <div className="m3-card p-4">
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-28" />
      </div>
      <Skeleton className="h-6 w-12 rounded-full" />
    </div>
    <div className="mt-4 space-y-4">
      {FIELD_LINES.map((index: number) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
        </div>
      ))}
      <Skeleton className="h-16 w-full rounded-[var(--md-shape-sm)]" />
    </div>
  </div>
);

export const MetricListSkeleton = () => (
  <div className="shimmer-sweep space-y-4">
    <Skeleton className="h-6 w-40" />
    {FIELD_LINES.map((index: number) => (
      <MetricCardSkeleton key={index} />
    ))}
  </div>
);

export const DirectorySkeleton = () => (
  <div className="m3-card shimmer-sweep p-4">
    <Skeleton className="mb-3 h-3 w-12" />
    <div className="space-y-3">
      {[0, 1, 2, 3, 4, 5].map((index: number) => (
        <div key={index} className="flex items-center gap-2">
          <Skeleton className="h-6 w-6 rounded-full" />
          <Skeleton className="h-3.5 w-3/4" />
        </div>
      ))}
    </div>
  </div>
);
