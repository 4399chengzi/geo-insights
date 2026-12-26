import type { FC } from 'react';
import type { DashboardHomeProduct } from '@shared/api.interface';
import HomeCard from '@client/src/pages/dashboard/home/HomeCard';

interface MentionRankingProps {
  products: DashboardHomeProduct[];
  range: { start: string; end: string };
  onGroupChange: (category: string) => void;
}

const isSampled = (product: DashboardHomeProduct): boolean =>
  product.hasSample && product.validCount > 0;

const rateOf = (product: DashboardHomeProduct): number | null => {
  if (!isSampled(product)) return null;
  return (product.mentionCount / product.validCount) * 100;
};

const RankBadge: FC<{ index: number }> = ({ index }) => (
  <span
    className={`md-label-large flex h-9 w-9 shrink-0 items-center justify-center rounded-full tabular-nums ${
      index < 3
        ? 'bg-md-primary text-md-on-primary'
        : 'bg-md-surface-container text-md-on-surface-variant'
    }`}
  >
    {index + 1}
  </span>
);

const MentionRanking: FC<MentionRankingProps> = ({ products, range, onGroupChange }) => {
  const sorted = [...products].sort((a, b) => {
    const aSampled = isSampled(a);
    const bSampled = isSampled(b);
    if (aSampled !== bSampled) return aSampled ? -1 : 1;
    const aRate = rateOf(a) ?? 0;
    const bRate = rateOf(b) ?? 0;
    if (bRate !== aRate) return bRate - aRate;
    return a.productName.localeCompare(b.productName);
  });

  return (
    <HomeCard className="lg:h-full">
      <div className="space-y-2" aria-label="产品提及率排行榜">
        {sorted.map((product, index) => {
          const rate = rateOf(product);
          return (
            <button
              key={product.productId}
              type="button"
              title={`统计日期：${range.start} 至 ${range.end}`}
              aria-label={`查看 ${product.productName} 分组`}
              onClick={() => onGroupChange(product.category)}
              className={`m3-list-item flex w-full items-center gap-3 px-4 py-3 text-left ${
                index < 3 ? 'bg-md-primary-container' : ''
              }`}
            >
              <RankBadge index={index} />
              <span className="min-w-0 flex-1 truncate md-title-small text-md-on-surface">
                {product.productName}
              </span>
              {rate === null ? (
                <span className="md-body-small shrink-0 text-md-on-surface-variant">
                  暂无样本
                </span>
              ) : (
                <span className="md-headline-small shrink-0 tabular-nums text-md-on-surface">
                  {rate.toFixed(2)}
                  <span className="md-title-small ml-0.5 align-baseline">%</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </HomeCard>
  );
};

export default MentionRanking;
