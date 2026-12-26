import { useMemo, type FC } from 'react';
import type { DashboardHomeProduct } from '@shared/api.interface';
import HomeCard from '@client/src/pages/dashboard/home/HomeCard';
import {
  TrendChart,
  type TrendSeries,
} from '@client/src/pages/dashboard/components/TrendChart';
import { productColor } from '@client/src/pages/dashboard/dashboard-colors';

interface MentionTrendCardProps {
  products: DashboardHomeProduct[];
}

const MentionTrendCard: FC<MentionTrendCardProps> = ({ products }) => {
  const series = useMemo<TrendSeries[]>(
    () =>
      products.map((product) => ({
        key: product.productId,
        name: product.productName,
        color: productColor(product.productId),
        points: product.trend.map((point) => ({
          date: point.date,
          numerator: point.mentionCount,
          denominator: point.validCount,
        })),
      })),
    [products],
  );

  return (
    <HomeCard title="提及率趋势">
      <TrendChart
        series={series}
        kind="mention"
        legendLayout="grid"
        maxDefaultSelected={products.length}
        emptyHint="所选范围内暂无样本数据"
      />
    </HomeCard>
  );
};

export default MentionTrendCard;
