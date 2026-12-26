import { useMemo, type FC } from 'react';
import { EChart } from '@client/src/pages/dashboard/components/EChart';
import type { EChartsOption } from 'echarts';
import type {
  CallbackDataParams,
  TopLevelFormatterParams,
} from 'echarts/types/dist/shared';
import type { DashboardHomeProduct } from '@shared/api.interface';
import HomeCard from '@client/src/pages/dashboard/home/HomeCard';
import {
  CHART_AXIS_STYLE,
  CHART_TOOLTIP_CSS,
  DASHBOARD_TOKENS,
  M3_TOKENS,
  productColor,
} from '@client/src/pages/dashboard/dashboard-colors';

interface RecommendCompareCardProps {
  products: DashboardHomeProduct[];
  onGroupChange: (category: string) => void;
}

const SHORT_NAME_LIMIT = 6;

const rateOf = (product: DashboardHomeProduct): number => {
  if (product.validCount <= 0) return 0;
  return Number(((product.recommendedCount / product.validCount) * 100).toFixed(2));
};

const shortName = (name: string): string =>
  name.length > SHORT_NAME_LIMIT ? `${name.slice(0, SHORT_NAME_LIMIT)}…` : name;

const RecommendCompareCard: FC<RecommendCompareCardProps> = ({
  products,
  onGroupChange,
}) => {
  const hasSample = products.some((product) => product.validCount > 0);

  const option = useMemo<EChartsOption>(() => {
    const maxRate = products.reduce((max, product) => Math.max(max, rateOf(product)), 0);
    const ceiling = Math.min(Math.max(Math.ceil(maxRate * 1.3), 10), 100);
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
          const index = list[0]?.dataIndex ?? 0;
          const product = products[index];
          if (!product) return '';
          const head = `<div style="font-weight:600;margin-bottom:6px;">${product.productName}</div>`;
          if (product.validCount <= 0) {
            return `${head}<div style="color:${DASHBOARD_TOKENS.muted};">暂无样本</div>`;
          }
          const rate = rateOf(product).toFixed(2);
          return `${head}<div style="display:flex;align-items:baseline;gap:8px;"><span>明确推荐率</span><span style="margin-left:auto;font-weight:600;">${rate}%</span><span style="color:${DASHBOARD_TOKENS.muted};font-size:12px;">(${product.recommendedCount.toFixed(2)}/${product.validCount.toFixed(2)})</span></div>`;
        },
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '2%',
        top: '10%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: products.map((product) => product.productName),
        axisLabel: {
          color: CHART_AXIS_STYLE.axisLabel,
          interval: 0,
          hideOverlap: true,
          formatter: (value: string) => shortName(value),
        },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: ceiling,
        axisLabel: {
          color: CHART_AXIS_STYLE.axisLabel,
          formatter: (value: number) => `${value.toFixed(2)}%`,
        },
        splitLine: { lineStyle: { color: CHART_AXIS_STYLE.splitLine, type: 'dashed' } },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 22,
          barCategoryGap: '46%',
          data: products.map((product) => rateOf(product)),
          itemStyle: {
            color: (params: CallbackDataParams) => {
              const product = products[Number(params.dataIndex)];
              return product ? productColor(product.productId) : M3_TOKENS.outline;
            },
            borderRadius: [6, 6, 0, 0],
          },
        },
      ],
    };
  }, [products]);

  const onEvents = useMemo(
    () => ({
      click: (params: CallbackDataParams): void => {
        const product = products[Number(params.dataIndex)];
        if (product) onGroupChange(product.category);
      },
    }),
    [products, onGroupChange],
  );

  return (
    <HomeCard title="明确推荐率">
      {hasSample ? (
        <EChart
          option={option}
          theme="ud"
          className="h-[300px] w-full"
          onEvents={onEvents}
        />
      ) : (
        <div className="md-body-medium flex h-[300px] items-center justify-center text-md-on-surface-variant">
          所选范围内暂无样本数据
        </div>
      )}
    </HomeCard>
  );
};

export default RecommendCompareCard;
