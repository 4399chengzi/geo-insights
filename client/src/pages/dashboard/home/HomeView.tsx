import type { FC } from 'react';
import type { DashboardHomeProduct } from '@shared/api.interface';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import {
  useDashboardHome,
  type DashboardRange,
} from '@client/src/pages/dashboard/dashboard-api';
import MentionRanking from '@client/src/pages/dashboard/home/MentionRanking';
import MentionTrendCard from '@client/src/pages/dashboard/home/MentionTrendCard';
import RecommendCompareCard from '@client/src/pages/dashboard/home/RecommendCompareCard';

interface HomeViewProps {
  range: DashboardRange;
  onGroupChange: (category: string) => void;
}

const RankingSkeleton = () => (
  <div className="m3-card p-4">
    <div className="space-y-2">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-[8px] px-4 py-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  </div>
);

const ChartSkeleton = () => (
  <div className="m3-card p-4">
    <Skeleton className="h-5 w-32 rounded-[4px]" />
    <Skeleton className="mt-4 h-[300px] w-full rounded-[8px]" />
  </div>
);

const HomeView: FC<HomeViewProps> = ({ range, onGroupChange }) => {
  const { data, isLoading, isError, error, refetch } = useDashboardHome(range);

  const products: DashboardHomeProduct[] = data?.products ?? [];

  if (isLoading) {
    return (
      <div className="shimmer-sweep grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,430px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <div className="min-w-0">
          <RankingSkeleton />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="m3-card px-6 py-8 text-center">
        <p className="md-body-large font-medium text-md-error">
          {error instanceof Error ? error.message : '数据加载失败'}
        </p>
        <Button className="mt-4" onClick={() => void refetch()}>
          重试
        </Button>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="m3-card px-6 py-12 text-center">
        <p className="md-body-large text-md-on-surface-variant">
          所选范围内无可展示的产品数据
        </p>
      </div>
    );
  }

  return (
    <div className="blur-in grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,430px)]">
      <div className="flex min-w-0 flex-col gap-4">
        <MentionTrendCard products={products} />
        <RecommendCompareCard products={products} onGroupChange={onGroupChange} />
      </div>
      <div className="min-w-0">
        <MentionRanking
          products={products}
          range={{ start: range.start, end: range.end }}
          onGroupChange={onGroupChange}
        />
      </div>
    </div>
  );
};

export default HomeView;
