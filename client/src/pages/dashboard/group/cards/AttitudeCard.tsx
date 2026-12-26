import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MetricCard } from '@client/src/pages/dashboard/components/MetricCard';
import { DonutChart } from '@client/src/pages/dashboard/components/DonutChart';
import type { DonutItem } from '@client/src/pages/dashboard/components/DonutChart';
import {
  ATTITUDE_COLORS,
  ATTITUDE_LABELS,
  platformLabel,
  productColor,
} from '@client/src/pages/dashboard/dashboard-colors';
import type {
  DashboardGroupSummaryResponse,
  DashboardNegativeAnswer,
} from '@shared/api.interface';

const ATTITUDE_KEYS = ['positive', 'neutral', 'negative', 'mixed'] as const;

const percentOf = (value: number, total: number): number =>
  total > 0 ? (value / total) * 100 : 0;

const formatPercent = (value: number): string => `${value.toFixed(1)}%`;

interface AttitudeCardProps {
  summary: DashboardGroupSummaryResponse;
  selectedProductId: string;
  category: string;
}

interface SummaryTileProps {
  label: string;
  value: string;
  hint: string;
  tone?: 'default' | 'negative';
}

const SummaryTile = ({ label, value, hint, tone = 'default' }: SummaryTileProps) => (
  <div className="m3-panel px-3 py-2.5">
    <div className="md-body-small text-md-on-surface-variant">{label}</div>
    <div
      className={`md-headline-small mt-0.5 tabular-nums ${
        tone === 'negative' ? 'text-md-error' : 'text-md-on-surface'
      }`}
    >
      {value}
    </div>
    <div className="md-body-small text-md-on-surface-variant">{hint}</div>
  </div>
);

const SectionTitle = ({ children }: { children: string }) => (
  <h4 className="md-title-small text-md-on-surface">{children}</h4>
);

const AnswerQuote = ({
  answer,
  category,
}: {
  answer: DashboardNegativeAnswer;
  category: string;
}) => {
  const question = answer.question || '相关提问';
  const body = (
    <figure className="rounded-[8px] bg-md-primary-container p-3 transition-colors hover:bg-md-surface-container-high">
      <div className="flex items-center gap-2 md-body-small text-md-on-surface-variant">
        <span className="shrink-0 rounded-full bg-md-surface-container-lowest px-2 py-0.5 font-medium text-md-primary">
          {platformLabel(answer.platform)}
        </span>
        <span className="truncate">{question}</span>
      </div>
      <blockquote className="mt-2 line-clamp-3 md-body-small text-md-on-primary-container">
        “{answer.answer}”
      </blockquote>
      <span className="md-label-medium mt-2 inline-block text-md-primary">
        查看全文
      </span>
    </figure>
  );
  if (!answer.attemptId) {
    return body;
  }
  return (
    <Link
      to={`/dashboard/answer/${encodeURIComponent(answer.attemptId)}?category=${encodeURIComponent(category)}`}
      aria-label={`查看完整回答：${question}`}
      className="block rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary"
    >
      {body}
    </Link>
  );
};

export const AttitudeCard = ({ summary, selectedProductId, category }: AttitudeCardProps) => {
  const products = useMemo(
    () =>
      selectedProductId === 'all'
        ? summary.products
        : summary.products.filter((product) => product.productId === selectedProductId),
    [summary.products, selectedProductId],
  );

  const totals = useMemo(() => {
    let positive = 0;
    let negative = 0;
    let evaluable = 0;
    let unevaluated = 0;
    for (const product of products) {
      const attitude = summary.attitude[product.productId];
      const productEvaluable = attitude?.evaluable ?? 0;
      positive += attitude?.positive ?? 0;
      negative += attitude?.negative ?? 0;
      evaluable += productEvaluable;
      unevaluated += Math.max((attitude?.reviewCount ?? 0) - productEvaluable, 0);
    }
    return {
      positive,
      negative,
      evaluable,
      unevaluated,
      negativeRate: percentOf(negative, evaluable),
      positiveRate: percentOf(positive, evaluable),
    };
  }, [products, summary.attitude]);

  const platformRows = useMemo(() => {
    const focusIds = new Set(products.map((product) => product.productId));
    const acc = new Map<string, { negative: number; evaluable: number }>();
    for (const row of summary.attitudeInsights.platformNegative) {
      if (!focusIds.has(row.productId)) continue;
      const current = acc.get(row.platform) ?? { negative: 0, evaluable: 0 };
      current.negative += row.negative;
      current.evaluable += row.evaluable;
      acc.set(row.platform, current);
    }
    return [...acc.entries()]
      .map(([platform, value]) => ({
        platform,
        negative: value.negative,
        evaluable: value.evaluable,
        rate: percentOf(value.negative, value.evaluable),
      }))
      .sort((left, right) => right.negative - left.negative)
      .slice(0, 4);
  }, [products, summary.attitudeInsights.platformNegative]);

  const questions = useMemo(() => {
    const focusIds = new Set(products.map((product) => product.productId));
    return summary.attitudeInsights.topNegativeQuestions
      .filter((item) => focusIds.has(item.productId))
      .sort((left, right) => right.negative - left.negative)
      .slice(0, 3)
      .map((item) => ({
        ...item,
        rate: percentOf(item.negative, item.evaluable),
      }));
  }, [products, summary.attitudeInsights.topNegativeQuestions]);

  const answers = useMemo(() => {
    const focusIds = new Set(products.map((product) => product.productId));
    const negativeByPrompt = new Map(
      summary.attitudeInsights.topNegativeQuestions.map((item) => [
        item.promptId,
        item.negative,
      ]),
    );
    const sorted = summary.attitudeInsights.negativeAnswers
      .filter((item) => focusIds.has(item.productId))
      .sort(
        (left, right) =>
          (negativeByPrompt.get(right.promptId) ?? 0) -
          (negativeByPrompt.get(left.promptId) ?? 0),
      );
    const picked: DashboardNegativeAnswer[] = [];
    const seenPrompt = new Set<string>();
    for (const item of sorted) {
      if (seenPrompt.has(item.promptId)) continue;
      seenPrompt.add(item.promptId);
      picked.push(item);
      if (picked.length >= 2) break;
    }
    return picked;
  }, [products, summary.attitudeInsights.negativeAnswers, summary.attitudeInsights.topNegativeQuestions]);

  const sources = useMemo(() => {
    const focusIds = new Set(products.map((product) => product.productId));
    const acc = new Map<string, { domain: string; name: string; count: number }>();
    for (const row of summary.attitudeInsights.negativeSources) {
      if (!focusIds.has(row.productId)) continue;
      const current = acc.get(row.domain) ?? { domain: row.domain, name: row.name, count: 0 };
      current.count += row.count;
      acc.set(row.domain, current);
    }
    return [...acc.values()].sort((left, right) => right.count - left.count).slice(0, 6);
  }, [products, summary.attitudeInsights.negativeSources]);

  return (
    <MetricCard
      no="04"
      title="品牌态度分布"
      caliber="态度分布基于可评估回答；负面洞察取窗口内负面集中的问题及其真实回答与引用来源，回答本身未必逐条标注态度。"
      className="xl:h-[660px]"
      bodyClassName="min-h-0 overflow-y-auto overscroll-contain"
    >
      {products.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryTile
              label="负面回答"
              value={totals.negative.toLocaleString()}
              hint={`占可评估 ${formatPercent(totals.negativeRate)}`}
              tone="negative"
            />
            <SummaryTile
              label="可评估回答"
              value={totals.evaluable.toLocaleString()}
              hint="已形成明确态度判断"
            />
            <SummaryTile
              label="正面回答"
              value={totals.positive.toLocaleString()}
              hint={`占可评估 ${formatPercent(totals.positiveRate)}`}
            />
          </div>

          <div className="space-y-2.5">
            {products.map((product) => {
              const attitude = summary.attitude[product.productId];
              const evaluable = attitude?.evaluable ?? 0;
              const negativeRate = percentOf(attitude?.negative ?? 0, evaluable);
              const donutItems: DonutItem[] = attitude
                ? ATTITUDE_KEYS.filter((key) => attitude[key] > 0).map((key) => ({
                    name: ATTITUDE_LABELS[key],
                    value: attitude[key],
                    color: ATTITUDE_COLORS[key],
                  }))
                : [];
              return (
                <div
                  key={product.productId}
                  className="m3-panel p-3"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: productColor(product.productId) }}
                    />
                    <span className="md-title-small text-md-on-surface">
                      {product.productName}
                    </span>
                    <span className="md-label-medium rounded-full bg-md-error-container px-2 py-0.5 text-md-on-error-container">
                      负面 {formatPercent(negativeRate)}
                    </span>
                    <span className="md-body-small ml-auto tabular-nums text-md-on-surface-variant">
                      可评估 {evaluable} · 负面 {attitude?.negative ?? 0} 条
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="w-[96px] shrink-0">
                      {donutItems.length > 0 ? (
                        <DonutChart
                          items={donutItems}
                          centerValue={formatPercent(
                            percentOf(attitude?.positive ?? 0, evaluable),
                          )}
                          centerLabel="正面占比"
                          height={96}
                        />
                      ) : (
                        <div className="flex h-[96px] items-center justify-center rounded-[8px] bg-md-surface-container text-md-body-small text-md-on-surface-variant">
                          暂无态度样本
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex h-2 overflow-hidden rounded-full bg-md-surface-container-high">
                        {ATTITUDE_KEYS.map((key) => (
                          <span
                            key={key}
                            className="h-full"
                            style={{
                              width: `${percentOf(attitude?.[key] ?? 0, evaluable)}%`,
                              backgroundColor: ATTITUDE_COLORS[key],
                            }}
                          />
                        ))}
                      </div>
                      <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                        {ATTITUDE_KEYS.map((key) => (
                          <span
                            key={key}
                            className="flex items-center gap-1 md-body-small text-md-on-surface-variant"
                          >
                            <span
                              className="inline-block h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: ATTITUDE_COLORS[key] }}
                            />
                            {ATTITUDE_LABELS[key]}
                            <span className="tabular-nums text-md-on-surface">
                              {attitude?.[key] ?? 0}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {platformRows.length > 0 && (
            <section>
              <SectionTitle>负面集中平台</SectionTitle>
              <div className="mt-2 space-y-1.5">
                {platformRows.map((row) => (
                  <div key={row.platform} className="flex items-center gap-2 md-body-small">
                    <span className="w-14 shrink-0 text-md-on-surface-variant">
                      {platformLabel(row.platform)}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-md-surface-container-high">
                      <div
                        className="h-full rounded-full bg-md-error"
                        style={{ width: `${Math.min(row.rate, 100)}%` }}
                      />
                    </div>
                    <span className="w-28 shrink-0 text-right tabular-nums text-md-on-surface-variant">
                      {row.negative} / {row.evaluable}（{formatPercent(row.rate)}）
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {questions.length > 0 && (
            <section>
              <SectionTitle>负面集中的问题</SectionTitle>
              <ul className="mt-2 space-y-2">
                {questions.map((item, index) => (
                  <li
                    key={`${item.productId}-${item.promptId}`}
                    className="m3-panel px-3 py-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <span className="md-label-medium mt-0.5 shrink-0 rounded-full bg-md-primary-container px-2 text-md-on-primary-container">
                        {index + 1}
                      </span>
                      <p className="min-w-0 flex-1 md-body-small text-md-on-surface">
                        {item.question || item.concernName || '未命名问题'}
                      </p>
                      <span className="shrink-0 md-body-small tabular-nums text-md-on-surface-variant">
                        负面 {item.negative} · 样本 {item.evaluable}
                      </span>
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-md-outline-variant">
                      <div
                        className="h-full rounded-full bg-md-error"
                        style={{ width: `${Math.min(item.rate, 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {answers.length > 0 && (
            <section>
              <SectionTitle>负面问题下的真实回答</SectionTitle>
              <div className="mt-2 space-y-2">
                {answers.map((answer, index) => (
                  <AnswerQuote
                    key={`${answer.productId}-${answer.citedAt}-${index}`}
                    answer={answer}
                    category={category}
                  />
                ))}
              </div>
            </section>
          )}

          {sources.length > 0 && (
            <section>
              <SectionTitle>负面问题回答的引用来源</SectionTitle>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sources.map((source) => (
                  <span
                    key={source.domain}
                    className="m3-chip inline-flex items-center gap-1 px-2.5 py-1 md-body-small"
                  >
                    <span className="max-w-[180px] truncate text-md-on-surface">
                      {source.name}
                    </span>
                    <span className="font-medium tabular-nums text-md-primary">
                      {source.count}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="md-body-medium flex h-[240px] items-center justify-center text-md-on-surface-variant">
          该分组暂无态度分布数据
        </div>
      )}
    </MetricCard>
  );
};
