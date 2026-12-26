import { useMemo, useState } from 'react';
import { MetricCard } from '@client/src/pages/dashboard/components/MetricCard';
import {
  TrendChart,
  type TrendSeries,
} from '@client/src/pages/dashboard/components/TrendChart';
import {
  M3_TOKENS,
  platformLabel,
  productColor,
} from '@client/src/pages/dashboard/dashboard-colors';
import type {
  DashboardGroupProduct,
  DashboardGroupSummaryResponse,
  DashboardGroupTrendsResponse,
  DashboardPlatformStatus,
  DashboardRatioPoint,
} from '@shared/api.interface';

const formatRate = (numerator: number, denominator: number): string =>
  denominator > 0 ? `${((numerator / denominator) * 100).toFixed(2)}%` : '暂无样本';

const pickProducts = (
  products: DashboardGroupProduct[],
  selectedProductId: string,
): DashboardGroupProduct[] =>
  selectedProductId === 'all'
    ? products
    : products.filter((product) => product.productId === selectedProductId);

const ValueChip = ({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) => (
  <div className="m3-panel min-w-[132px] px-3 py-2">
    <div className="md-body-small text-md-on-surface-variant">{label}</div>
    <div className="md-title-large mt-0.5 tabular-nums text-md-on-surface">
      {value}
    </div>
    <div className="md-body-small text-md-on-surface-variant">{detail}</div>
  </div>
);

interface MentionTrendCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

interface CompetitorSeries {
  productId: string;
  name: string;
  points: { date: string; mentionCount: number; validCount: number }[];
  rate: number;
}

const COMPETITOR_DEFAULT_LIMIT = 5;

export const MentionTrendCard = ({
  summary,
  trends,
  selectedProductId,
}: MentionTrendCardProps) => {
  const [showAllCompetitors, setShowAllCompetitors] = useState<boolean>(false);
  const products = pickProducts(summary.products, selectedProductId);
  const ownSeries: TrendSeries[] = products.map((product) => ({
    key: product.productId,
    name: product.productName,
    color: productColor(product.productId),
    points: (trends.mentionTrend[product.productId] ?? []).map((point) => ({
      date: point.date,
      numerator: point.mentionCount,
      denominator: point.validCount,
    })),
  }));

  const competitors = useMemo<CompetitorSeries[]>(() => {
    const list = Object.entries(trends.competitorTrend).map(([productId, points]) => {
      const mentionCount = points.reduce((sum, point) => sum + point.mentionCount, 0);
      const validCount = points.reduce((sum, point) => sum + point.validCount, 0);
      return {
        productId,
        name: trends.competitorNames[productId] ?? productId,
        points,
        rate: validCount > 0 ? mentionCount / validCount : -1,
      };
    });
    return list.sort((a, b) => b.rate - a.rate);
  }, [trends.competitorTrend, trends.competitorNames]);

  const visibleCompetitors = showAllCompetitors
    ? competitors
    : competitors.slice(0, COMPETITOR_DEFAULT_LIMIT);

  const compareSeries: TrendSeries[] = [
    ...ownSeries.map((item) => ({ ...item, name: `${item.name}（自有）`, emphasis: true })),
    ...visibleCompetitors.map((item) => ({
      key: item.productId,
      name: item.name,
      color: productColor(item.productId),
      points: item.points.map((point) => ({
        date: point.date,
        numerator: point.mentionCount,
        denominator: point.validCount,
      })),
      dashed: true,
    })),
  ];

  return (
    <MetricCard
      no="01"
      title="提及率与提及量趋势"
      caliber="提及率=提及该产品的有效回答数/总有效回答数；周/月为原始计数加总后重算；断点=当日无有效样本。"
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {products.map((product) => {
          const metric = summary.mention[product.productId];
          const mentionCount = metric?.mentionCount ?? 0;
          const validCount = metric?.validCount ?? 0;
          return (
            <ValueChip
              key={product.productId}
              label={product.productName}
              value={formatRate(mentionCount, validCount)}
              detail={`提及 ${mentionCount} / 样本 ${validCount}`}
            />
          );
        })}
      </div>
      <TrendChart series={ownSeries} kind="mention" emptyHint="窗口内暂无提及趋势样本" />
      <div className="mt-4 border-t border-md-outline-variant pt-4">
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-2">
          <h4 className="md-title-small text-md-on-surface">自有与竞品提及率对比</h4>
          <span className="md-body-small text-md-on-surface-variant">
            实线加粗=自有产品，虚线=竞品（默认按窗口提及率取前 {COMPETITOR_DEFAULT_LIMIT} 名）
          </span>
          {competitors.length > COMPETITOR_DEFAULT_LIMIT ? (
            <button
              type="button"
              aria-pressed={showAllCompetitors}
              onClick={() => setShowAllCompetitors((prev) => !prev)}
              className="m3-chip md-label-medium ml-auto h-8 px-3"
            >
              {showAllCompetitors
                ? `只看前 ${COMPETITOR_DEFAULT_LIMIT} 名竞品`
                : `显示全部 ${competitors.length} 个竞品`}
            </button>
          ) : null}
        </div>
        {compareSeries.length > ownSeries.length ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 md-body-small text-md-on-surface-variant">
              {products.map((product) => {
                const metric = summary.mention[product.productId];
                return (
                  <span
                    key={product.productId}
                    className="flex items-center gap-1.5 rounded-full bg-md-primary-container px-2 py-0.5 text-md-on-primary-container"
                  >
                    <span className="inline-block h-1.5 w-3 rounded-full bg-md-primary" />
                    <b className="font-medium">{product.productName}（自有）</b>
                    {formatRate(metric?.mentionCount ?? 0, metric?.validCount ?? 0)}
                  </span>
                );
              })}
              {visibleCompetitors.map((item) => (
                <span key={item.productId} className="flex items-center gap-1">
                  <span
                    className="inline-block h-1.5 w-3 rounded-full"
                    style={{ backgroundColor: productColor(item.productId) }}
                  />
                  {item.name}
                  <b className="font-medium tabular-nums text-md-on-surface">
                    {item.rate >= 0 ? `${(item.rate * 100).toFixed(2)}%` : '暂无样本'}
                  </b>
                </span>
              ))}
            </div>
            <TrendChart
              series={compareSeries}
              kind="mention"
              emptyHint="窗口内暂无竞品提及样本"
              maxDefaultSelected={compareSeries.length}
            />
          </>
        ) : (
          <div className="m3-panel flex h-[120px] items-center justify-center md-body-medium text-md-on-surface-variant">
            该分组在当前窗口内暂无竞品提及样本
          </div>
        )}
      </div>
    </MetricCard>
  );
};

const platformStatusMeta = (
  status: DashboardPlatformStatus | undefined,
): { dot: string; label: string; detail: string } => {
  if (!status || !status.sampled) {
    return { dot: M3_TOKENS.surfaceContainerHighest, label: '暂无样本', detail: '' };
  }
  if (status.mentioned) {
    return {
      dot: M3_TOKENS.success,
      label: '已提及',
      detail: `提及 ${status.mentionCount} / 样本 ${status.validCount}`,
    };
  }
  return { dot: M3_TOKENS.outline, label: '未提及', detail: '0.00%' };
};

interface PlatformCoverageCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const PlatformCoverageCard = ({
  summary,
  trends,
  selectedProductId,
}: PlatformCoverageCardProps) => {
  const products = pickProducts(summary.products, selectedProductId);
  const series: TrendSeries[] = products.map((product) => ({
    key: product.productId,
    name: product.productName,
    color: productColor(product.productId),
    points: (trends.platformTrend[product.productId] ?? []).map((point) => ({
      date: point.date,
      numerator: point.platformMentioned,
      denominator: point.platformTotal,
    })),
  }));
  const showProductName = products.length > 1;

  return (
    <MetricCard
      no="06"
      title="跨平台覆盖度"
      caliber="应覆盖平台=全局平台清单（含未采样）；已提及=窗口内该平台有效样本中提及过本品。"
    >
      <TrendChart series={series} kind="platform" emptyHint="窗口内暂无平台覆盖样本" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {summary.allPlatforms.map((platform) => (
          <div key={platform} className="m3-panel px-3 py-2.5">
            <div className="md-title-small text-md-on-surface">{platformLabel(platform)}</div>
            <div className="mt-1 space-y-1">
              {products.map((product) => {
                const status = (summary.platforms[product.productId] ?? []).find(
                  (entry) => entry.platform === platform,
                );
                const meta = platformStatusMeta(status);
                return (
                  <div
                    key={product.productId}
                    className="flex flex-wrap items-center gap-1.5 md-body-small"
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: meta.dot }}
                    />
                    <span className="text-md-on-surface">{meta.label}</span>
                    {showProductName ? (
                      <span className="text-md-on-surface-variant">
                        {product.productName}
                      </span>
                    ) : null}
                    {meta.detail ? (
                      <span className="ml-auto text-md-on-surface-variant">
                        {meta.detail}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </MetricCard>
  );
};

interface RankTrendCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const RankTrendCard = ({
  summary,
  trends,
  selectedProductId,
}: RankTrendCardProps) => {
  const products = pickProducts(summary.products, selectedProductId);
  const series: TrendSeries[] = products.map((product) => ({
    key: product.productId,
    name: product.productName,
    color: productColor(product.productId),
    points: (trends.rankTrend[product.productId] ?? []).map((point) => ({
      date: point.date,
      numerator: point.rankSum,
      denominator: point.rankedCount,
    })),
  }));

  return (
    <MetricCard
      no="07"
      title="有条件平均排名"
      caliber="平均排名=进入排名回答的名次之和/进入排名回答数；名次越小越优。"
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {products.map((product) => {
          const metric = summary.avgRank[product.productId];
          const rankedCount = metric?.rankedCount ?? 0;
          const rankSum = metric?.rankSum ?? 0;
          const value = rankedCount > 0 ? (rankSum / rankedCount).toFixed(2) : '暂无样本';
          return (
            <ValueChip
              key={product.productId}
              label={product.productName}
              value={value}
              detail={`进入排名 ${rankedCount} 条`}
            />
          );
        })}
      </div>
      <TrendChart series={series} kind="rank" emptyHint="窗口内暂无进入排名的回答" />
    </MetricCard>
  );
};

interface RatioCardConfig {
  no: string;
  title: string;
  caliber: string;
  trendKey: 'top3Trend' | 'firstRankTrend' | 'winTrend';
  windowValue: (
    summary: DashboardGroupSummaryResponse,
    productId: string,
  ) => { value: string; detail: string };
}

interface RatioTrendCardProps {
  config: RatioCardConfig;
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

const RatioTrendCard = ({
  config,
  summary,
  trends,
  selectedProductId,
}: RatioTrendCardProps) => {
  const products = pickProducts(summary.products, selectedProductId);
  const source: Record<string, DashboardRatioPoint[]> = trends[config.trendKey];
  const series: TrendSeries[] = products.map((product) => ({
    key: product.productId,
    name: product.productName,
    color: productColor(product.productId),
    points: (source[product.productId] ?? []).map((point) => ({
      date: point.date,
      numerator: point.numerator,
      denominator: point.denominator,
    })),
  }));

  return (
    <MetricCard no={config.no} title={config.title} caliber={config.caliber}>
      <div className="mb-3 flex flex-wrap gap-2">
        {products.map((product) => {
          const meta = config.windowValue(summary, product.productId);
          return (
            <ValueChip
              key={product.productId}
              label={product.productName}
              value={meta.value}
              detail={meta.detail}
            />
          );
        })}
      </div>
      <TrendChart series={series} kind="ratio" emptyHint="窗口内暂无样本数据" />
    </MetricCard>
  );
};

const TOP3_CONFIG: RatioCardConfig = {
  no: '08',
  title: 'Top3 推荐覆盖率',
  caliber: 'Top3 覆盖率=推荐位次进入前 3 的回答数/有效回答数。',
  trendKey: 'top3Trend',
  windowValue: (summary, productId) => {
    const metric = summary.top3[productId];
    return {
      value: formatRate(metric?.numerator ?? 0, metric?.denominator ?? 0),
      detail: `进入前 3 ${metric?.numerator ?? 0} / 样本 ${metric?.denominator ?? 0}`,
    };
  },
};

const FIRST_RANK_CONFIG: RatioCardConfig = {
  no: '09',
  title: '首位推荐覆盖率',
  caliber: '首位覆盖率=推荐位次第 1 的回答数/有效回答数。',
  trendKey: 'firstRankTrend',
  windowValue: (summary, productId) => {
    const metric = summary.firstRank[productId];
    return {
      value: formatRate(metric?.numerator ?? 0, metric?.denominator ?? 0),
      detail: `首位 ${metric?.numerator ?? 0} / 样本 ${metric?.denominator ?? 0}`,
    };
  },
};

const WIN_RATE_CONFIG: RatioCardConfig = {
  no: '12',
  title: '推荐胜率',
  caliber:
    '推荐胜率=明确推荐本品的回答数/出现可比推荐场景的回答数；仅本品维度统计，暂无按竞品拆分的可比数据。',
  trendKey: 'winTrend',
  windowValue: (summary, productId) => {
    const metric = summary.winRate[productId];
    return {
      value: formatRate(metric?.winCount ?? 0, metric?.comparableCount ?? 0),
      detail: `明确推荐 ${metric?.winCount ?? 0} / 可比场景 ${metric?.comparableCount ?? 0}`,
    };
  },
};

interface Top3CoverageCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const Top3CoverageCard = ({
  summary,
  trends,
  selectedProductId,
}: Top3CoverageCardProps) => (
  <RatioTrendCard
    config={TOP3_CONFIG}
    summary={summary}
    trends={trends}
    selectedProductId={selectedProductId}
  />
);

interface FirstRankCoverageCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const FirstRankCoverageCard = ({
  summary,
  trends,
  selectedProductId,
}: FirstRankCoverageCardProps) => (
  <RatioTrendCard
    config={FIRST_RANK_CONFIG}
    summary={summary}
    trends={trends}
    selectedProductId={selectedProductId}
  />
);

interface RecommendWinRateCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const RecommendWinRateCard = ({
  summary,
  trends,
  selectedProductId,
}: RecommendWinRateCardProps) => (
  <RatioTrendCard
    config={WIN_RATE_CONFIG}
    summary={summary}
    trends={trends}
    selectedProductId={selectedProductId}
  />
);
