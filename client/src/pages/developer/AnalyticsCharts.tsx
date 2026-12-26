import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import EChart from '@client/src/pages/dashboard/components/EChart';
import type {
  DevAnalyticsLatencyPoint,
  DevAnalyticsPageViewPoint,
  DevAnalyticsUserPoint,
} from '@shared/api.interface';

interface ChartPalette {
  primary: string;
  secondary: string;
  tertiary: string;
  label: string;
  line: string;
}

/** 图表颜色只取自 m3.css 的 --md-* 角色，不写死色值 */
const readPalette = (): ChartPalette => {
  const styles = getComputedStyle(document.documentElement);
  const read = (token: string): string => styles.getPropertyValue(token).trim();
  return {
    primary: read('--md-primary'),
    secondary: read('--md-secondary'),
    tertiary: read('--md-tertiary'),
    label: read('--md-on-surface-variant'),
    line: read('--md-outline-variant'),
  };
};

const shortDate = (date: string): string => date.slice(5);

const baseAxis = (palette: ChartPalette) => ({
  axisLabel: { color: palette.label },
  axisLine: { lineStyle: { color: palette.line } },
});

export const UserTrendChart = ({ userTrend }: { userTrend: DevAnalyticsUserPoint[] }) => {
  const palette = useMemo(readPalette, []);
  const option: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, data: ['活跃用户', '新增用户', '累计用户'] },
      grid: { left: '3%', right: '4%', top: 24, bottom: '22%', containLabel: true },
      xAxis: {
        type: 'category',
        data: userTrend.map((point) => shortDate(point.date)),
        ...baseAxis(palette),
      },
      yAxis: [
        {
          type: 'value',
          min: 0,
          axisLabel: { color: palette.label },
          splitLine: { lineStyle: { color: palette.line } },
        },
        {
          type: 'value',
          min: 0,
          axisLabel: { color: palette.label },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '活跃用户',
          type: 'line',
          data: userTrend.map((point) => point.activeUsers),
          itemStyle: { color: palette.primary },
          lineStyle: { width: 2.5 },
        },
        {
          name: '新增用户',
          type: 'line',
          data: userTrend.map((point) => point.newUsers),
          itemStyle: { color: palette.tertiary },
          lineStyle: { width: 2.5 },
        },
        {
          name: '累计用户',
          type: 'line',
          yAxisIndex: 1,
          data: userTrend.map((point) => point.totalUsers),
          itemStyle: { color: palette.secondary },
          lineStyle: { width: 2, type: 'dashed' },
        },
      ],
    }),
    [userTrend, palette],
  );

  return <EChart option={option} className="h-[300px] w-full" />;
};

export const PageViewTrendChart = ({
  pageViewTrend,
}: {
  pageViewTrend: DevAnalyticsPageViewPoint[];
}) => {
  const palette = useMemo(readPalette, []);
  const option: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, data: ['桌面端', '移动端'] },
      grid: { left: '3%', right: '4%', top: 24, bottom: '22%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: pageViewTrend.map((point) => shortDate(point.date)),
        ...baseAxis(palette),
      },
      yAxis: {
        type: 'value',
        min: 0,
        axisLabel: { color: palette.label },
        splitLine: { lineStyle: { color: palette.line } },
      },
      series: [
        {
          name: '桌面端',
          type: 'bar',
          stack: 'pv',
          data: pageViewTrend.map((point) => point.desktop),
          itemStyle: { color: palette.primary, borderRadius: [6, 6, 0, 0] },
        },
        {
          name: '移动端',
          type: 'bar',
          stack: 'pv',
          data: pageViewTrend.map((point) => point.mobile),
          itemStyle: { color: palette.secondary, borderRadius: [6, 6, 0, 0] },
        },
      ],
    }),
    [pageViewTrend, palette],
  );

  return <EChart option={option} className="h-[300px] w-full" />;
};

export const LatencyTrendChart = ({
  latencyTrend,
}: {
  latencyTrend: DevAnalyticsLatencyPoint[];
}) => {
  const palette = useMemo(readPalette, []);
  const option: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, data: ['P50', 'P99'] },
      grid: { left: '3%', right: '4%', top: 24, bottom: '22%', containLabel: true },
      xAxis: {
        type: 'category',
        data: latencyTrend.map((point) => shortDate(point.date)),
        ...baseAxis(palette),
      },
      yAxis: {
        type: 'value',
        min: 0,
        name: '毫秒',
        axisLabel: { color: palette.label },
        splitLine: { lineStyle: { color: palette.line } },
      },
      series: [
        {
          name: 'P50',
          type: 'line',
          data: latencyTrend.map((point) => point.p50),
          itemStyle: { color: palette.secondary },
          lineStyle: { width: 2.5 },
        },
        {
          name: 'P99',
          type: 'line',
          data: latencyTrend.map((point) => point.p99),
          itemStyle: { color: palette.primary },
          lineStyle: { width: 2.5 },
        },
      ],
    }),
    [latencyTrend, palette],
  );

  return <EChart option={option} className="h-[300px] w-full" />;
};
