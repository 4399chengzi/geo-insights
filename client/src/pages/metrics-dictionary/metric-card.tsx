import type { MetricDicItem } from '@shared/api.interface';
import { cardIdOf, splitHighlight, type HighlightPart } from './metric-utils';

interface MetricCardProps {
  metric: MetricDicItem;
  keyword: string;
}

const HighlightedText = ({ text, keyword }: { text: string; keyword: string }) => (
  <>
    {splitHighlight(text, keyword).map((part: HighlightPart, index: number) =>
      part.hit ? (
        <mark
          key={index}
          className="rounded-[var(--md-shape-xs)] bg-md-primary-container px-0.5 text-md-on-primary-container"
        >
          {part.text}
        </mark>
      ) : (
        <span key={index}>{part.text}</span>
      ),
    )}
  </>
);

const SectionLabel = ({ children }: { children: string }) => (
  <p className="md-label-large text-md-on-surface-variant">{children}</p>
);

const priorityClass = (priority: MetricDicItem['priority']): string =>
  priority === 'P0'
    ? 'bg-md-primary-container text-md-on-primary-container'
    : 'bg-md-surface-container-highest text-md-on-surface-variant';

const MetricCard = ({ metric, keyword }: MetricCardProps) => (
  <article
    id={cardIdOf(metric.metric_code)}
    data-metric-card={metric.metric_code}
    className="m3-card scroll-mt-24 p-4"
  >
    <header className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h3 className="md-title-medium break-words text-md-on-surface">
          <HighlightedText text={metric.metric_name} keyword={keyword} />
        </h3>
        {metric.aliases.length > 0 && (
          <p className="mt-1 break-words md-body-small text-md-on-surface-variant">
            别名：<HighlightedText text={metric.aliases.join(' · ')} keyword={keyword} />
          </p>
        )}
      </div>
      <span
        className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 md-label-medium ${priorityClass(
          metric.priority,
        )}`}
      >
        {metric.priority}
      </span>
    </header>

    <div className="mt-4 space-y-4">
      <div>
        <SectionLabel>定义</SectionLabel>
        <p className="mt-1 break-words md-body-medium text-md-on-surface">{metric.definition}</p>
      </div>

      <div>
        <SectionLabel>业务决策价值</SectionLabel>
        <p className="mt-1 break-words md-body-medium text-md-on-surface">
          {metric.business_value}
        </p>
      </div>

      <div>
        <SectionLabel>计算公式</SectionLabel>
        <div className="m3-panel mt-1 whitespace-pre-wrap break-words px-4 py-3 font-mono md-body-medium text-md-on-surface">
          {metric.formula}
        </div>
      </div>

      {metric.example.available && (
        <div>
          <SectionLabel>真实数据案例</SectionLabel>
          <div className="mt-1 whitespace-pre-wrap break-words rounded-[var(--md-shape-sm)] bg-md-primary-container px-4 py-3 md-body-medium text-md-on-primary-container">
            {metric.example.text}
          </div>
        </div>
      )}
    </div>
  </article>
);

export default MetricCard;
