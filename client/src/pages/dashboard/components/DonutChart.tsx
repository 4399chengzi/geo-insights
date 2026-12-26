import { EChart } from '@client/src/pages/dashboard/components/EChart';
import {
  CHART_TOOLTIP_CSS,
  DASHBOARD_TOKENS,
  M3_TOKENS,
} from '@client/src/pages/dashboard/dashboard-colors';
import type { EChartsOption } from 'echarts';
import type { CallbackDataParams } from 'echarts/types/dist/shared';

export interface DonutItem {
  name: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  items: DonutItem[];
  centerValue?: string;
  centerLabel?: string;
  height?: number;
}

export const DonutChart = ({
  items,
  centerValue,
  centerLabel,
  height = 300,
}: DonutChartProps) => {
  const compact = height < 160;
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const option: EChartsOption = {
    tooltip: {
      trigger: 'item',
      backgroundColor: DASHBOARD_TOKENS.panel,
      borderColor: DASHBOARD_TOKENS.border,
      textStyle: { color: DASHBOARD_TOKENS.ink, fontSize: 12 },
      extraCssText: CHART_TOOLTIP_CSS,
      formatter: (params: CallbackDataParams) => {
        const percent = total > 0 ? ((Number(params.value) / total) * 100).toFixed(1) : '0.0';
        return `${params.name}：${params.value}（${percent}%）`;
      },
    },
    graphic: centerValue
      ? [
          {
            type: 'text',
            left: 'center',
            top: '40%',
            style: {
              text: centerValue,
              align: 'center',
              fill: M3_TOKENS.onSurface,
              fontSize: compact ? 13 : 22,
              fontWeight: 700,
            },
          },
          {
            type: 'text',
            left: 'center',
            top: '52%',
            style: {
              text: centerLabel ?? '',
              align: 'center',
              fill: M3_TOKENS.onSurfaceVariant,
              fontSize: compact ? 11 : 12,
            },
          },
        ]
      : undefined,
    series: [
      {
        type: 'pie',
        radius: ['57%', '83%'],
        center: ['50%', '48%'],
        avoidLabelOverlap: true,
        padAngle: 2,
        label: { show: false },
        emphasis: { label: { show: false } },
        data: items.map((item) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color, borderRadius: 4 },
        })),
      },
    ],
  };
  return (
    <div style={{ height }}>
      <EChart option={option} theme="ud" className="h-full w-full" />
    </div>
  );
};
