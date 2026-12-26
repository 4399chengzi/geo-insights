import { useMemo, useState } from 'react';
import { EChart } from '@client/src/pages/dashboard/components/EChart';
import {
  CHART_AXIS_STYLE,
  CHART_TOOLTIP_CSS,
  DASHBOARD_TOKENS,
} from '@client/src/pages/dashboard/dashboard-colors';
import type { EChartsOption } from 'echarts';
import type { TopLevelFormatterParams } from 'echarts/types/dist/shared';
import dayjs from 'dayjs';

export type TrendPointKind = 'mention' | 'ratio' | 'rank' | 'platform';
export type TrendGranularity = 'day' | 'week' | 'month';
export type TrendChartType = 'line' | 'bar';

export interface TrendPoint {
  date: string;
  numerator: number;
  denominator: number;
}

export interface TrendSeries {
  key: string;
  name: string;
  color: string;
  points: TrendPoint[];
  /** 对比视图中的自有产品：线加粗、提升层级 */
  emphasis?: boolean;
  /** 对比视图中的竞品：细虚线 */
  dashed?: boolean;
}

interface TrendChartProps {
  series: TrendSeries[];
  kind: TrendPointKind;
  emptyHint?: string;
  maxDefaultSelected?: number;
  legendLayout?: 'scroll' | 'grid';
}

const GRANULARITY_OPTIONS: { value: TrendGranularity; label: string }[] = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
];

const groupKey = (date: string, granularity: TrendGranularity): string => {
  if (granularity === 'month') return date.slice(0, 7);
  if (granularity === 'week') {
    const day = dayjs(date);
    const dow = (day.day() + 6) % 7;
    return day.subtract(dow, 'day').format('YYYY-MM-DD');
  }
  return date;
};

const rateOf = (numerator: number, denominator: number, kind: TrendPointKind): number | null => {
  if (denominator <= 0) return null;
  const raw = numerator / denominator;
  return kind === 'rank' ? Number(raw.toFixed(2)) : Number((raw * 100).toFixed(2));
};

const displayRate = (numerator: number, denominator: number, kind: TrendPointKind): string => {
  const value = rateOf(numerator, denominator, kind);
  if (value === null) return '暂无样本';
  return kind === 'rank' ? value.toFixed(2) : `${value.toFixed(2)}%`;
};


const axisLabelFormat = (value: string, granularity: TrendGranularity): string => {
  if (granularity === 'month') return value;
  if (granularity === 'week') return `${dayjs(value).format('MM-DD')}周`;
  return dayjs(value).format('MM-DD');
};

const ControllerButton = ({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className="m3-chip md-label-medium h-8 px-3"
  >
    {children}
  </button>
);

export const TrendChart = ({
  series,
  kind,
  emptyHint,
  maxDefaultSelected = 5,
  legendLayout = 'scroll',
}: TrendChartProps) => {
  const [granularity, setGranularity] = useState<TrendGranularity>('day');
  const [chartType, setChartType] = useState<TrendChartType>('line');
  const [selectedOverride, setSelectedOverride] = useState<Record<string, boolean> | null>(
    null,
  );

  const aggregated = useMemo(() => {
    return series.map((item) => {
      const buckets = new Map<string, { numerator: number; denominator: number }>();
      item.points.forEach((point) => {
        const key = groupKey(point.date, granularity);
        const bucket = buckets.get(key);
        if (bucket) {
          bucket.numerator += point.numerator;
          bucket.denominator += point.denominator;
        } else {
          buckets.set(key, { numerator: point.numerator, denominator: point.denominator });
        }
      });
      const points = Array.from(buckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => ({ date, ...value }));
      return { ...item, points };
    });
  }, [series, granularity]);

  const allDates = useMemo(() => {
    const set = new Set<string>();
    aggregated.forEach((item) => item.points.forEach((point) => set.add(point.date)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [aggregated]);

  const defaultSelected = useMemo<Record<string, boolean>>(() => {
    if (aggregated.length <= maxDefaultSelected) return {};
    const result: Record<string, boolean> = {};
    aggregated.forEach((item, index) => {
      result[item.name] = index < maxDefaultSelected;
    });
    return result;
  }, [aggregated, maxDefaultSelected]);
  const selected = selectedOverride ?? defaultSelected;
  const legendSelected = Object.keys(selected).length ? selected : undefined;

  const option = useMemo<EChartsOption>(() => {
    const seriesData = aggregated.map((item) => ({
      name: item.name,
      type: chartType === 'line' ? ('line' as const) : ('bar' as const),
      data: allDates.map((date) => {
        const point = item.points.find((entry) => entry.date === date);
        if (!point) return null;
        return rateOf(point.numerator, point.denominator, kind);
      }),
      itemStyle: {
        color: item.color,
        borderRadius: chartType === 'bar' ? [6, 6, 0, 0] : undefined,
      },
      lineStyle: {
        width: item.emphasis ? 3.2 : item.dashed ? 1.6 : 2.5,
        type: item.dashed ? ('dashed' as const) : ('solid' as const),
      },
      symbolSize: item.emphasis ? 7 : item.dashed ? 5 : 6,
      z: item.emphasis ? 6 : 2,
      connectNulls: false,
      barMaxWidth: 22,
    }));
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: DASHBOARD_TOKENS.panel,
        borderColor: DASHBOARD_TOKENS.border,
        textStyle: { color: DASHBOARD_TOKENS.ink, fontSize: 12 },
        extraCssText: `${CHART_TOOLTIP_CSS}max-height:340px;overflow-y:auto;`,
        formatter: (params: TopLevelFormatterParams) => {
          const list = Array.isArray(params) ? params : [params];
          const index = list[0]?.dataIndex ?? 0;
          const date = allDates[index] ?? '';
          const rows = list.map((entry) => {
            const item = aggregated.find((candidate) => candidate.name === entry.seriesName);
            const point = item?.points[index];
            const empty = entry.value === null || entry.value === undefined;
            const valuePart = empty
              ? `<span style="margin-left:auto;color:${DASHBOARD_TOKENS.muted};">暂无样本</span>`
              : `<span style="margin-left:auto;font-weight:600;">${entry.value}${kind === 'rank' ? '' : '%'}</span><span style="color:${DASHBOARD_TOKENS.muted};font-size:12px;">(${Number(point?.numerator ?? 0).toFixed(2)}/${Number(point?.denominator ?? 0).toFixed(2)})</span>`;
            return `<div style="display:flex;align-items:center;gap:8px;min-width:250px;padding:2px 0;"><span style="display:inline-block;flex:none;width:8px;height:8px;border-radius:2px;background:${entry.color};"></span><span>${entry.seriesName}</span>${valuePart}</div>`;
          });
          const title = granularity === 'month' ? date : dayjs(date).format('YYYY-MM-DD');
          return `<div style="font-weight:600;margin-bottom:6px;">${title}</div>${rows.join('')}`;
        },
      },
      legend: {
        show: legendLayout === 'scroll',
        type: 'scroll',
        bottom: 0,
        selected: legendSelected,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 14,
        textStyle: { color: CHART_AXIS_STYLE.axisLabel, fontSize: 12 },
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: legendLayout === 'grid' ? '4%' : '20%',
        top: '10%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: allDates,
        boundaryGap: chartType === 'bar',
        axisLabel: {
          color: CHART_AXIS_STYLE.axisLabel,
          formatter: (value: string) => axisLabelFormat(value, granularity),
        },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: CHART_AXIS_STYLE.splitLine, type: 'dashed' } },
      },
      yAxis: {
        type: 'value',
        inverse: kind === 'rank',
        min: kind === 'rank' ? 1 : undefined,
        axisLabel: {
          color: CHART_AXIS_STYLE.axisLabel,
          formatter: (value: number) =>
            kind === 'rank' ? String(value) : `${value.toFixed(2)}%`,
        },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: CHART_AXIS_STYLE.splitLine, type: 'dashed' } },
        max: (entry) => {
          if (kind === 'rank') return entry.max;
          const ceiling = Math.ceil(Number(entry.max) * 1.2);
          return Math.min(Math.max(ceiling, 10), 100);
        },
      },
      series: seriesData,
    };
  }, [aggregated, allDates, chartType, granularity, kind, legendLayout, legendSelected]);

  const hasData = series.some((item) => item.points.length > 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <div role="group" aria-label="时间粒度" className="flex items-center gap-2">
          {GRANULARITY_OPTIONS.map((optionItem) => (
            <ControllerButton
              key={optionItem.value}
              active={granularity === optionItem.value}
              onClick={() => setGranularity(optionItem.value)}
            >
              {optionItem.label}
            </ControllerButton>
          ))}
        </div>
        <div role="group" aria-label="图表类型" className="flex items-center gap-2">
          <ControllerButton active={chartType === 'line'} onClick={() => setChartType('line')}>
            折线
          </ControllerButton>
          <ControllerButton active={chartType === 'bar'} onClick={() => setChartType('bar')}>
            柱状
          </ControllerButton>
        </div>
      </div>
      {hasData ? (
        <EChart option={option} theme="ud" className="h-[300px] w-full" />
      ) : (
        <div className="md-body-medium flex h-[300px] items-center justify-center text-md-on-surface-variant">
          {emptyHint ?? '所选范围内暂无样本数据'}
        </div>
      )}
      {legendLayout === 'grid' && hasData ? (
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 xl:grid-cols-4">
          {aggregated.map((item) => {
            const active = selected[item.name] !== false;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setSelectedOverride({ ...selected, [item.name]: !active })
                }
                className="flex min-w-0 items-center gap-2 text-left"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: item.color, opacity: active ? 1 : 0.35 }}
                />
                <span
                  className={`md-body-small truncate ${
                    active ? 'text-md-on-surface-variant' : 'text-md-outline'
                  }`}
                >
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
