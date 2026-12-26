import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import type { TopLevelFormatterParams } from 'echarts/types/dist/shared';
import { ChevronDown } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@client/src/components/ui/collapsible';
import { MetricCard } from '@client/src/pages/dashboard/components/MetricCard';
import { EChart } from '@client/src/pages/dashboard/components/EChart';
import { DonutChart } from '@client/src/pages/dashboard/components/DonutChart';
import type { DonutItem } from '@client/src/pages/dashboard/components/DonutChart';
import {
  CHART_AXIS_STYLE,
  CHART_TOOLTIP_CSS,
  DASHBOARD_TOKENS,
  JOURNEY_ORDER,
  M3_TOKENS,
  productColor,
} from '@client/src/pages/dashboard/dashboard-colors';
import type {
  DashboardGroupProduct,
  DashboardGroupSummaryResponse,
  DashboardJourneyRow,
  GeoCitationStatsResponse,
} from '@shared/api.interface';

const formatPercent = (value: number): string => `${value.toFixed(2)}%`;

const pickProducts = (
  products: DashboardGroupProduct[],
  selectedProductId: string,
): DashboardGroupProduct[] =>
  selectedProductId === 'all'
    ? products
    : products.filter((product) => product.productId === selectedProductId);

interface VoiceShareCardProps {
  summary: DashboardGroupSummaryResponse;
}

export const VoiceShareCard = ({ summary }: VoiceShareCardProps) => {
  const sorted = useMemo(
    () => [...summary.share].sort((a, b) => b.mentionCount - a.mentionCount),
    [summary.share],
  );
  const total = sorted.reduce((sum, item) => sum + item.mentionCount, 0);
  const ownTotal = sorted
    .filter((item) => item.own)
    .reduce((sum, item) => sum + item.mentionCount, 0);

  const donutItems = useMemo<DonutItem[]>(() => {
    const positive = sorted.filter((item) => item.mentionCount > 0);
    const head = positive.slice(0, 4).map((item) => ({
      name: item.productName || '未命名产品',
      value: item.mentionCount,
      color: item.own ? productColor(item.productId) : M3_TOKENS.outline,
    }));
    const restTotal = positive
      .slice(4)
      .reduce((sum, item) => sum + item.mentionCount, 0);
    if (restTotal > 0) {
      head.push({ name: '其他', value: restTotal, color: M3_TOKENS.surfaceContainerHighest });
    }
    return head;
  }, [sorted]);

  return (
    <MetricCard
      no="10"
      title="监测品牌声量份额"
      caliber="声量份额=该产品提及数/全部监测产品（本品+竞品）提及总数；竞品为本品监测范围内出现的产品。"
    >
      {total > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          <DonutChart
            items={donutItems}
            centerValue={formatPercent((ownTotal / total) * 100)}
            centerLabel="本品合计"
          />
          <div className="max-h-[300px] overflow-y-auto pr-1">
            <div className="md-body-small flex items-center border-b border-md-outline-variant pb-1.5 text-md-on-surface-variant">
              <span>产品</span>
              <span className="ml-auto w-12 text-right">提及数</span>
              <span className="w-16 text-right">份额</span>
            </div>
            {sorted.map((item) => (
              <div
                key={item.productId}
                className="flex items-center gap-2 border-b border-md-outline-variant py-2 md-body-medium"
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: item.own
                      ? productColor(item.productId)
                      : M3_TOKENS.outline,
                  }}
                />
                <span className="truncate text-md-on-surface">
                  {item.productName || '未命名产品'}
                </span>
                {item.own ? (
                  <span className="md-label-medium shrink-0 rounded-full bg-md-primary-container px-2 text-md-on-primary-container">
                    本品
                  </span>
                ) : null}
                <span className="ml-auto w-12 shrink-0 text-right tabular-nums text-md-on-surface-variant">
                  {item.mentionCount}
                </span>
                <span className="w-16 shrink-0 text-right font-medium tabular-nums text-md-on-surface">
                  {formatPercent(total > 0 ? (item.mentionCount / total) * 100 : 0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="m3-panel flex h-[240px] items-center justify-center md-body-medium text-md-on-surface-variant">
          窗口内暂无声量份额数据
        </div>
      )}
    </MetricCard>
  );
};


const journeyRate = (row: DashboardJourneyRow): number | null =>
  row.validCount > 0 ? (row.mentionCount / row.validCount) * 100 : null;

interface JourneyCardProps {
  summary: DashboardGroupSummaryResponse;
  selectedProductId: string;
}

export const JourneyCard = ({ summary, selectedProductId }: JourneyCardProps) => {
  const products = pickProducts(summary.products, selectedProductId);

  const rowMap = useMemo(() => {
    const map = new Map<string, DashboardJourneyRow>();
    summary.journey.forEach((row) => {
      map.set(`${row.productId}::${row.journey}`, row);
    });
    return map;
  }, [summary.journey]);

  const hasSample = summary.journey.some(
    (row) => row.validCount > 0 && products.some((product) => product.productId === row.productId),
  );

  const journeyGroups = useMemo(
    () =>
      JOURNEY_ORDER.map((journey) => {
        const rows = summary.journey.filter(
          (row) =>
            row.journey === journey &&
            products.some((product) => product.productId === row.productId),
        );
        const mentionCount = rows.reduce((sum, row) => sum + row.mentionCount, 0);
        const validCount = rows.reduce((sum, row) => sum + row.validCount, 0);
        const prompts = Array.from(new Set(rows.flatMap((row) => row.prompts))).slice(0, 50);
        return {
          journey,
          rate: validCount > 0 ? (mentionCount / validCount) * 100 : null,
          mentionCount,
          validCount,
          prompts,
        };
      }),
    [products, summary.journey],
  );

  const option = useMemo<EChartsOption>(() => {
    const seriesData = products.map((product) => ({
      name: product.productName,
      type: 'bar' as const,
      barGap: '30%',
      barMaxWidth: 22,
      itemStyle: { color: productColor(product.productId), borderRadius: [6, 6, 0, 0] },
      data: JOURNEY_ORDER.map((journey) => {
        const row = rowMap.get(`${product.productId}::${journey}`);
        if (!row) return null;
        const rate = journeyRate(row);
        return rate === null ? null : Number(rate.toFixed(2));
      }),
    }));
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: DASHBOARD_TOKENS.panel,
        borderColor: DASHBOARD_TOKENS.border,
        textStyle: { color: DASHBOARD_TOKENS.ink, fontSize: 12 },
        extraCssText: CHART_TOOLTIP_CSS,
        formatter: (params: TopLevelFormatterParams) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0];
          const journey = first ? String(first.name) : '';
          const lines = list.map((entry) => {
            const product = products.find(
              (candidate) => candidate.productName === entry.seriesName,
            );
            const row = product ? rowMap.get(`${product.productId}::${journey}`) : undefined;
            const value =
              entry.value === null || entry.value === undefined
                ? '暂无样本'
                : `${Number(entry.value).toFixed(2)}%`;
            const sample = row ? `（提及 ${row.mentionCount} / 样本 ${row.validCount}）` : '';
            return `<div style="display:flex;align-items:center;gap:6px;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${entry.color};"></span>${entry.seriesName}：${value}<span style="color:${DASHBOARD_TOKENS.muted};font-size:12px;">${sample}</span></div>`;
          });
          return `<div style="font-weight:600;margin-bottom:4px;">${journey}</div>${lines.join('')}`;
        },
      },
      legend: {
        type: 'scroll',
        bottom: 0,
        textStyle: { color: CHART_AXIS_STYLE.axisLabel, fontSize: 12 },
      },
      grid: { left: '3%', right: '4%', bottom: '18%', top: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        data: JOURNEY_ORDER,
        boundaryGap: true,
        axisLabel: { color: CHART_AXIS_STYLE.axisLabel },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: CHART_AXIS_STYLE.axisLabel, formatter: '{value}%' },
      },
      series: seriesData,
    };
  }, [products, rowMap]);

  return (
    <MetricCard
      no="13"
      title="主题（旅程）提及率"
      caliber="主题提及率=该旅程主题下的提及数/有效回答数；主题=认知/比较/决策/使用四类。"
    >
      {hasSample ? (
        <EChart option={option} theme="ud" className="h-[300px] w-full" />
      ) : (
        <div className="m3-panel flex h-[300px] items-center justify-center md-body-medium text-md-on-surface-variant">
          窗口内暂无主题提及样本
        </div>
      )}
      <Collapsible className="mt-4 border-t border-md-outline-variant pt-3">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="m3-chip md-label-large inline-flex h-8 items-center gap-1 px-3"
          >
            查看各主题问题原文
            <ChevronDown size={16} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-2 space-y-3">
            {journeyGroups.map((group) => (
              <div key={group.journey}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="md-title-small text-md-on-surface">{group.journey}</span>
                  <span className="md-body-small tabular-nums text-md-on-surface-variant">
                    {group.rate === null ? '暂无样本' : `${group.rate.toFixed(2)}%`} · 提及{' '}
                    {group.mentionCount} / 样本 {group.validCount}
                  </span>
                </div>
                <ul className="mt-1 space-y-1">
                  {group.prompts.map((prompt, index) => (
                    <li
                      key={`${group.journey}-${index}-${prompt.slice(0, 12)}`}
                      className="break-words md-body-small text-md-on-surface-variant"
                    >
                      {prompt}
                    </li>
                  ))}
                  {group.prompts.length === 0 ? (
                    <li className="md-body-small text-md-on-surface-variant">
                      该主题下暂无问题原文
                    </li>
                  ) : null}
                </ul>
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </MetricCard>
  );
};

interface SourceDistributionCardProps {
  citations: GeoCitationStatsResponse | undefined;
}

export const SourceDistributionCard = ({ citations }: SourceDistributionCardProps) => {
  const items = (citations?.items ?? []).filter((item) => !item.isOther);
  const total = citations?.citationTotal ?? 0;
  const maxCount = items.reduce((max, item) => Math.max(max, item.count), 0);
  const topShare = items.reduce((sum, item) => sum + item.share, 0);

  return (
    <MetricCard
      no="05"
      title="引用来源分布"
      caliber="引用来源=有效回答中引用的外部 URL（同一回答同一 URL 只计一次），按域名合并 www 后统计；展示引用最多的前 10 个来源，其他来源不单列；分组级口径，不随产品筛选变化。"
    >
      {items.length > 0 ? (
        <>
          <div className="m3-panel mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 py-2.5 md-body-small text-md-on-surface-variant">
            <span>引用总数</span>
            <span className="md-title-small tabular-nums text-md-on-surface">
              {total}
            </span>
            <span>来源域名</span>
            <span className="md-title-small tabular-nums text-md-on-surface">
              {items.length}
            </span>
            <span className="md-body-small ml-auto text-md-on-surface-variant">
              Top {items.length} 合计占比 {topShare.toFixed(1)}%
            </span>
          </div>
          <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
            {items.map((item, index) => {
              const width = maxCount > 0 ? Math.max((item.count / maxCount) * 100, 2) : 0;
              return (
                <div key={item.domain}>
                  <div className="flex items-center gap-2 md-body-medium">
                    <span className="md-body-small w-4 shrink-0 text-right tabular-nums text-md-on-surface-variant">
                      {index + 1}
                    </span>
                    <span className="truncate text-md-on-surface" title={item.domain}>
                      {item.label}
                    </span>
                    <span className="ml-auto shrink-0 tabular-nums text-md-on-surface-variant">
                      {item.count} 次
                    </span>
                    <span className="w-14 shrink-0 text-right font-medium tabular-nums text-md-on-surface">
                      {item.share.toFixed(1)}%
                    </span>
                  </div>
                  <div className="ml-6 mt-1 h-1.5 rounded-full bg-md-surface-container-high">
                    <div
                      className="h-full rounded-full bg-md-primary"
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="m3-panel flex h-[240px] items-center justify-center md-body-medium text-md-on-surface-variant">
          窗口内暂无引用来源数据
        </div>
      )}
    </MetricCard>
  );
};
