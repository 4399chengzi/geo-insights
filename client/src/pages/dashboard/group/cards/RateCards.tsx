import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { Input } from '@client/src/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/components/ui/popover';
import { MetricCard } from '@client/src/pages/dashboard/components/MetricCard';
import {
  TrendChart,
  type TrendSeries,
} from '@client/src/pages/dashboard/components/TrendChart';
import { productColor } from '@client/src/pages/dashboard/dashboard-colors';
import type {
  DashboardCoverageItem,
  DashboardGroupProduct,
  DashboardGroupSummaryResponse,
  DashboardGroupTrendsResponse,
} from '@shared/api.interface';

const pickProducts = (
  products: DashboardGroupProduct[],
  selectedProductId: string,
): DashboardGroupProduct[] =>
  selectedProductId === 'all'
    ? products
    : products.filter((product) => product.productId === selectedProductId);

const PromptCell = ({ text }: { text: string }) => (
  <Popover>
    <PopoverTrigger asChild>
      <button
        type="button"
        className="line-clamp-2 break-words text-left md-body-medium text-md-on-surface transition-colors hover:text-md-primary"
      >
        {text}
      </button>
    </PopoverTrigger>
    <PopoverContent
      side="bottom"
      collisionPadding={12}
      className="max-w-[calc(100vw-2rem)] md-body-small text-md-on-surface-variant sm:max-w-96"
    >
      {text}
    </PopoverContent>
  </Popover>
);

type CoverageFilter = 'all' | 'uncovered' | 'covered';

const coverageHint = (rate: number | null, covered: number, total: number): string => {
  if (rate === null) return '所选范围内暂无有效问题样本，切换时间窗口或产品后再看。';
  if (rate >= 80)
    return `绝大多数问题（${covered}/${total}）中 AI 已提及本品，接下来可以重点优化竞品对比与推荐话术。`;
  if (rate >= 50)
    return `约一半问题能被 AI 提及（${covered}/${total}），优先补齐未覆盖问题的权威内容供给。`;
  return `提及覆盖偏低（${covered}/${total}），建议先从下方的未覆盖问题入手，逐条补充可被引用的权威内容。`;
};

interface QuestionCoverageCardProps {
  summary: DashboardGroupSummaryResponse;
  selectedProductId: string;
}

export const QuestionCoverageCard = ({
  summary,
  selectedProductId,
}: QuestionCoverageCardProps) => {
  const [keyword, setKeyword] = useState<string>('');
  const [filter, setFilter] = useState<CoverageFilter>('all');
  const [expanded, setExpanded] = useState<boolean>(false);

  const mergedItems = useMemo<DashboardCoverageItem[]>(() => {
    const productIds =
      selectedProductId === 'all'
        ? summary.products.map((product) => product.productId)
        : [selectedProductId];
    const merged = new Map<string, DashboardCoverageItem>();
    productIds.forEach((productId) => {
      const items = summary.coverage[productId]?.items ?? [];
      items.forEach((item) => {
        const previous = merged.get(item.promptId);
        if (!previous) {
          merged.set(item.promptId, { ...item });
          return;
        }
        merged.set(item.promptId, {
          ...previous,
          covered: previous.covered || item.covered,
          mentionCount: previous.mentionCount + item.mentionCount,
          validCount: previous.validCount + item.validCount,
        });
      });
    });
    return Array.from(merged.values()).sort((a, b) => {
      if (a.covered !== b.covered) return a.covered ? 1 : -1;
      return b.validCount - a.validCount;
    });
  }, [summary.coverage, summary.products, selectedProductId]);

  const totalCount = mergedItems.length;
  const coveredCount = mergedItems.filter((item) => item.covered).length;
  const uncoveredCount = totalCount - coveredCount;
  const rate = totalCount > 0 ? (coveredCount / totalCount) * 100 : null;

  const filteredItems = useMemo<DashboardCoverageItem[]>(() => {
    const trimmed = keyword.trim();
    return mergedItems.filter((item) => {
      if (filter === 'covered' && !item.covered) return false;
      if (filter === 'uncovered' && item.covered) return false;
      return trimmed ? item.promptText.includes(trimmed) : true;
    });
  }, [mergedItems, filter, keyword]);

  const visibleItems = expanded ? filteredItems : filteredItems.slice(0, 8);

  const filters: { key: CoverageFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: totalCount },
    { key: 'uncovered', label: '未覆盖', count: uncoveredCount },
    { key: 'covered', label: '已覆盖', count: coveredCount },
  ];

  return (
    <MetricCard
      no="03"
      title="问题覆盖率"
      caliber="纳入统计的问题=窗口内有有效样本的去重问题；覆盖率=有提及的问题数/纳入统计问题数。"
      className="xl:h-[660px]"
      bodyClassName="flex min-h-0 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="shrink-0 rounded-[8px] bg-md-primary-container px-4 py-3.5 text-md-on-primary-container">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="md-headline-large tabular-nums">
              {rate === null ? '暂无样本' : `${rate.toFixed(1)}%`}
            </span>
            <span className="md-body-small pb-0.5">
              窗口内 {coveredCount} / {totalCount} 个问题被 AI 提及
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-md-surface">
              <div
                className="h-full rounded-full bg-md-primary transition-[width] duration-500"
                style={{ width: `${rate ?? 0}%` }}
              />
            </div>
            <span className="md-label-medium shrink-0">
              {uncoveredCount} 个待覆盖
            </span>
          </div>
          <p className="md-body-small mt-2.5">
            {coverageHint(rate, coveredCount, totalCount)}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2" role="group" aria-label="覆盖率筛选">
            {filters.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(item.key);
                    setExpanded(false);
                  }}
                  className="m3-chip md-label-medium h-8 px-3"
                >
                  {item.label}
                  <span className="ml-1 tabular-nums">{item.count}</span>
                </button>
              );
            })}
          </div>
          <div className="relative sm:ml-auto sm:w-56">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-md-on-surface-variant"
            />
            <Input
              aria-label="搜索问题"
              placeholder="搜索问题关键词"
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setExpanded(false);
              }}
              className="m3-field h-10 pl-9 pr-9"
            />
            {keyword ? (
              <button
                type="button"
                aria-label="清除搜索"
                onClick={() => setKeyword('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-md-on-surface-variant hover:text-md-on-surface"
              >
                <X size={16} />
              </button>
            ) : null}
          </div>
        </div>

        {totalCount === 0 ? (
          <div className="m3-panel flex min-h-[160px] flex-1 items-center justify-center md-body-medium text-md-on-surface-variant">
            所选范围内暂无问题样本
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="m3-panel flex min-h-[160px] flex-1 flex-col items-center justify-center gap-2 md-body-medium text-md-on-surface-variant">
            没有符合条件的问题
            <button
              type="button"
              onClick={() => {
                setKeyword('');
                setFilter('all');
              }}
              className="md-label-medium text-md-primary hover:underline"
            >
              清除筛选条件
            </button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="md-body-small flex shrink-0 items-center justify-between px-2 pb-1 text-md-on-surface-variant">
              <span>问题（点击可看全文）</span>
              <span>提及 / 样本</span>
            </div>
            <ul className="min-h-0 flex-1 divide-y divide-md-outline-variant overflow-y-auto overscroll-contain">
              {visibleItems.map((item) => (
                <li key={item.promptId} className="flex items-start gap-2.5 py-2.5">
                  <span
                    aria-label={item.covered ? '已提及' : '未提及'}
                    className={
                      item.covered
                        ? 'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-md-success-container text-md-success'
                        : 'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-md-outline bg-md-surface-container-lowest'
                    }
                  >
                    {item.covered ? <Check size={11} strokeWidth={3} /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <PromptCell text={item.promptText} />
                    {filter === 'uncovered' && !item.covered ? (
                      <p className="md-body-small mt-0.5 text-md-on-surface-variant">
                        该问题下 AI 尚未提及本品
                      </p>
                    ) : null}
                  </div>
                  <span className="md-body-medium shrink-0 pt-0.5 tabular-nums text-md-on-surface-variant">
                    <b
                      className={`font-medium ${
                        item.covered ? 'text-md-on-surface' : 'text-md-primary'
                      }`}
                    >
                      {item.mentionCount}
                    </b>
                    <span> / {item.validCount}</span>
                  </span>
                </li>
              ))}
            </ul>
            {filteredItems.length > 8 ? (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="m3-chip md-label-medium mt-2 h-8 w-full shrink-0"
              >
                {expanded ? '收起' : `展开全部 ${filteredItems.length} 条`}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </MetricCard>
  );
};

const formatRecommendRate = (numerator: number, denominator: number): string =>
  denominator > 0 ? `${((numerator / denominator) * 100).toFixed(2)}%` : '暂无样本';

const RecommendChip = ({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) => (
  <div className="m3-panel flex flex-wrap items-baseline gap-1.5 px-3 py-1.5">
    <span className="md-body-small text-md-on-surface-variant">{label}</span>
    <span className="md-title-small tabular-nums text-md-on-surface">{value}</span>
    <span className="md-body-small text-md-on-surface-variant">{detail}</span>
  </div>
);

const RECOMMEND_COMPETITOR_LIMIT = 5;

interface RecommendRateCardProps {
  summary: DashboardGroupSummaryResponse;
  trends: DashboardGroupTrendsResponse;
  selectedProductId: string;
}

export const RecommendRateCard = ({
  summary,
  trends,
  selectedProductId,
}: RecommendRateCardProps) => {
  const [showAllCompetitors, setShowAllCompetitors] = useState<boolean>(false);
  const products = pickProducts(summary.products, selectedProductId);
  const ownProductIds = useMemo(
    () => new Set(summary.products.map((product) => product.productId)),
    [summary.products],
  );

  const ownRates = products.map((product) => {
    const metric = summary.recommend[product.productId];
    return {
      productId: product.productId,
      productName: product.productName,
      recommendedCount: metric?.recommendedCount ?? 0,
      validCount: metric?.validCount ?? 0,
    };
  });

  const ownSeries: TrendSeries[] = ownRates.map((item) => ({
    key: item.productId,
    name: item.productName,
    color: productColor(item.productId),
    points: (trends.recommendTrend[item.productId] ?? []).map((point) => ({
      date: point.date,
      numerator: point.numerator,
      denominator: point.denominator,
    })),
  }));

  const competitors = useMemo(
    () =>
      summary.recommendAll
        .filter((item) => !ownProductIds.has(item.productId))
        .map((item) => ({
          ...item,
          rate: item.validCount > 0 ? item.recommendedCount / item.validCount : -1,
          points: trends.recommendTrend[item.productId] ?? [],
        }))
        .sort((left, right) => right.rate - left.rate),
    [summary.recommendAll, ownProductIds, trends.recommendTrend],
  );

  const visibleCompetitors = showAllCompetitors
    ? competitors
    : competitors.slice(0, RECOMMEND_COMPETITOR_LIMIT);

  const compareSeries: TrendSeries[] = [
    ...ownSeries.map((item) => ({ ...item, name: `${item.name}（自有）`, emphasis: true })),
    ...visibleCompetitors.map((item) => ({
      key: item.productId,
      name: item.productName,
      color: productColor(item.productId),
      points: item.points.map((point) => ({
        date: point.date,
        numerator: point.numerator,
        denominator: point.denominator,
      })),
      dashed: true,
    })),
  ];

  return (
    <MetricCard
      no="02"
      title="明确推荐率"
      caliber="明确推荐率=明确推荐该产品的回答数/有效回答数；周/月为原始计数加总后重算；断点=当日无有效样本。竞品按该组问题下被对比的品牌产品统计。"
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {ownRates.map((item) => (
          <RecommendChip
            key={item.productId}
            label={item.productName}
            value={formatRecommendRate(item.recommendedCount, item.validCount)}
            detail={`推荐 ${item.recommendedCount} / 样本 ${item.validCount}`}
          />
        ))}
      </div>
      <TrendChart
        series={ownSeries}
        kind="ratio"
        emptyHint="窗口内暂无明确推荐趋势样本"
      />
      <div className="mt-4 border-t border-md-outline-variant pt-4">
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-2">
          <h4 className="md-title-small text-md-on-surface">
            自有与竞品明确推荐率对比
          </h4>
          <span className="md-body-small text-md-on-surface-variant">
            实线加粗=自有产品，虚线=竞品（默认按窗口明确推荐率取前 {RECOMMEND_COMPETITOR_LIMIT} 名）
          </span>
          {competitors.length > RECOMMEND_COMPETITOR_LIMIT ? (
            <button
              type="button"
              aria-pressed={showAllCompetitors}
              onClick={() => setShowAllCompetitors((prev) => !prev)}
              className="m3-chip md-label-medium ml-auto h-8 px-3"
            >
              {showAllCompetitors
                ? `只看前 ${RECOMMEND_COMPETITOR_LIMIT} 名竞品`
                : `显示全部 ${competitors.length} 个竞品`}
            </button>
          ) : null}
        </div>
        {compareSeries.length > ownSeries.length ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 md-body-small text-md-on-surface-variant">
              {ownRates.map((item) => (
                <span
                  key={item.productId}
                  className="flex items-center gap-1.5 rounded-full bg-md-primary-container px-2 py-0.5 text-md-on-primary-container"
                >
                  <span className="inline-block h-1.5 w-3 rounded-full bg-md-primary" />
                  <b className="font-medium">{item.productName}（自有）</b>
                  {formatRecommendRate(item.recommendedCount, item.validCount)}
                </span>
              ))}
              {visibleCompetitors.map((item) => (
                <span key={item.productId} className="flex items-center gap-1">
                  <span
                    className="inline-block h-1.5 w-3 rounded-full"
                    style={{ backgroundColor: productColor(item.productId) }}
                  />
                  {item.productName}
                  <b className="font-medium tabular-nums text-md-on-surface">
                    {item.rate >= 0 ? `${(item.rate * 100).toFixed(2)}%` : '暂无样本'}
                  </b>
                </span>
              ))}
            </div>
            <TrendChart
              series={compareSeries}
              kind="ratio"
              emptyHint="窗口内暂无竞品明确推荐样本"
              maxDefaultSelected={compareSeries.length}
            />
          </>
        ) : (
          <div className="m3-panel flex h-[120px] items-center justify-center md-body-medium text-md-on-surface-variant">
            该分组在当前窗口内暂无竞品明确推荐样本
          </div>
        )}
      </div>
    </MetricCard>
  );
};
