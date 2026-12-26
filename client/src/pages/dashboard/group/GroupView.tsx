import { AlertCircle, ShieldAlert } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import type { DashboardRange } from '@client/src/pages/dashboard/dashboard-api';
import {
  DashboardApiError,
  useGroupCitations,
  useGroupSummary,
  useGroupTrends,
} from '@client/src/pages/dashboard/dashboard-api';
import {
  FirstRankCoverageCard,
  MentionTrendCard,
  PlatformCoverageCard,
  RankTrendCard,
  RecommendWinRateCard,
  Top3CoverageCard,
} from '@client/src/pages/dashboard/group/cards/TrendCards';
import {
  QuestionCoverageCard,
  RecommendRateCard,
} from '@client/src/pages/dashboard/group/cards/RateCards';
import {
  JourneyCard,
  SourceDistributionCard,
  VoiceShareCard,
} from '@client/src/pages/dashboard/group/cards/ShareCards';
import { AttitudeCard } from '@client/src/pages/dashboard/group/cards/AttitudeCard';
import {
  CompetitorGapCard,
} from '@client/src/pages/dashboard/group/cards/ListCards';

export interface GroupViewProps {
  category: string;
  range: DashboardRange;
}

const WIDE_CARD_INDEXES = [10];

const ALL_PRODUCTS = 'all';

const GroupSkeleton = () => (
  <div className="shimmer-sweep space-y-4">
    <div className="m3-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
      <Skeleton className="h-4 w-16 rounded-[4px]" />
      <Skeleton className="h-4 w-64 rounded-[4px]" />
      <Skeleton className="h-4 w-52 rounded-[4px] sm:ml-auto" />
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      {Array.from({ length: 13 }).map((_item, index) => (
        <div
          key={index}
          className={`m3-card p-4 ${
            WIDE_CARD_INDEXES.includes(index) ? 'xl:col-span-2' : ''
          }`}
        >
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-9 rounded-full" />
            <Skeleton className="h-4 w-36 rounded-[4px]" />
          </div>
          <Skeleton className="mt-4 h-[240px] w-full rounded-[8px]" />
        </div>
      ))}
    </div>
  </div>
);

const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message;
  return '数据加载失败，请稍后重试';
};

const GroupView = ({ category, range }: GroupViewProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const summaryQuery = useGroupSummary(category, range);
  const trendsQuery = useGroupTrends(category, range);
  const citationsQuery = useGroupCitations(category, range);

  const isLoading =
    summaryQuery.isLoading || trendsQuery.isLoading || citationsQuery.isLoading;
  const error =
    summaryQuery.error ?? trendsQuery.error ?? citationsQuery.error;
  const summary = summaryQuery.data;
  const trends = trendsQuery.data;
  const citations = citationsQuery.data;

  const handleRetry = (): void => {
    void summaryQuery.refetch();
    void trendsQuery.refetch();
    void citationsQuery.refetch();
  };

  const handleBackHome = (): void => {
    const next = new URLSearchParams(searchParams);
    next.set('group', 'home');
    setSearchParams(next);
  };

  if (isLoading) return <GroupSkeleton />;

  if (error instanceof DashboardApiError && error.status === 403) {
    return (
      <div className="m3-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <ShieldAlert size={24} className="text-md-error" />
        <p className="md-title-medium text-md-on-surface">无权限查看该分组看板</p>
        <Button className="mt-1" onClick={handleBackHome}>
          返回首页
        </Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="m3-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <AlertCircle size={24} className="text-md-error" />
        <p className="md-title-medium text-md-on-surface">{errorMessage(error)}</p>
        <Button className="mt-1" onClick={handleRetry}>
          重试
        </Button>
      </div>
    );
  }

  if (!summary || !trends || !citations) return <GroupSkeleton />;

  const isEmpty =
    summary.products.length === 0 &&
    summary.share.length === 0 &&
    summary.opportunity.length === 0;

  if (isEmpty) {
    return (
      <div className="m3-card px-6 py-16 text-center md-body-large text-md-on-surface-variant">
        该分组在所选窗口内暂无监测数据
      </div>
    );
  }

  return (
    <div className="blur-in space-y-4" data-ai-section-type="card-list">
      <div className="m3-card flex flex-col gap-2 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <span className="md-label-large shrink-0 text-md-on-surface-variant">监测产品</span>
        <span className="min-w-0 break-words md-body-medium text-md-on-surface">
          {summary.products.map((product) => product.productName).join('、') || '全部产品'}
        </span>
        <span className="md-body-small text-md-on-surface-variant sm:ml-auto">
          数据窗口 {summary.window.start} ~ {summary.window.end}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <MentionTrendCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <RecommendRateCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <QuestionCoverageCard summary={summary} selectedProductId={ALL_PRODUCTS} />
        <AttitudeCard summary={summary} selectedProductId={ALL_PRODUCTS} category={category} />
        <SourceDistributionCard citations={citations} />
        <PlatformCoverageCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <RankTrendCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <Top3CoverageCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <FirstRankCoverageCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <VoiceShareCard summary={summary} />
        <CompetitorGapCard summary={summary} className="xl:col-span-2" />
        <RecommendWinRateCard
          summary={summary}
          trends={trends}
          selectedProductId={ALL_PRODUCTS}
        />
        <JourneyCard summary={summary} selectedProductId={ALL_PRODUCTS} />
      </div>
    </div>
  );
};

export default GroupView;
