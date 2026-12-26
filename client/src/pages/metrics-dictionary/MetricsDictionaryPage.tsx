import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUp, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { GeoProductItem, MetricDicGroup, MetricDicItem } from '@shared/api.interface';
import MetricCard from './metric-card';
import { DirectorySidebar, MobileDirectoryBar } from './directory-nav';
import { DirectorySkeleton, MetricListSkeleton } from './skeletons';
import { useMetricDictionary, useMetricProductGroups } from './useMetricDictionary';
import {
  buildMonthOptions,
  cardIdOf,
  filterGroups,
  resolveErrorMessage,
  toMonthLabel,
} from './metric-utils';

interface EmptyBlockProps {
  title: string;
  hint: string;
  action?: ReactNode;
}

const EmptyBlock = ({ title, hint, action }: EmptyBlockProps) => (
  <div className="m3-card p-8 text-center">
    <p className="md-title-medium text-md-on-surface">{title}</p>
    <p className="mt-1 md-body-small text-md-on-surface-variant">{hint}</p>
    {action}
  </div>
);

const MetricsDictionaryPage = () => {
  const [searchParams] = useSearchParams();
  const [category, setCategory] = useState<string>(() => searchParams.get('category') ?? '');
  const [month, setMonth] = useState<string>(() => searchParams.get('month') ?? '');
  const [keyword, setKeyword] = useState<string>('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);
  const isEmbed = searchParams.get('embed') === '1';

  const dictionaryQuery = useMetricDictionary(category, month);
  const productsQuery = useMetricProductGroups();

  const products: GeoProductItem[] = productsQuery.data ?? [];
  const selectedProduct = useMemo(
    () => products.find((product: GeoProductItem) => product.name === category) ?? null,
    [products, category],
  );
  const monthOptions = useMemo(() => buildMonthOptions(selectedProduct), [selectedProduct]);

  const groups: MetricDicGroup[] = useMemo(
    () => dictionaryQuery.data?.groups ?? [],
    [dictionaryQuery.data],
  );
  const filteredGroups = useMemo(() => filterGroups(groups, keyword), [groups, keyword]);
  const visibleMetrics: MetricDicItem[] = useMemo(
    () => filteredGroups.flatMap((group: MetricDicGroup) => group.metrics),
    [filteredGroups],
  );
  const activeGroupNo = useMemo(() => {
    const matched = visibleMetrics.find(
      (metric: MetricDicItem) => metric.metric_code === activeCode,
    );
    return matched ? matched.group_no : null;
  }, [visibleMetrics, activeCode]);

  const scrollToMetric = useCallback((metricCode: string) => {
    setActiveCode(metricCode);
    const target = document.getElementById(cardIdOf(metricCode));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const scrollToGroup = useCallback(
    (groupNo: number) => {
      const matchedGroup = filteredGroups.find(
        (group: MetricDicGroup) => group.group_no === groupNo,
      );
      const firstMetric = matchedGroup?.metrics[0];
      if (firstMetric) scrollToMetric(firstMetric.metric_code);
    },
    [filteredGroups, scrollToMetric],
  );

  const handleCategoryChange = useCallback(
    (nextCategory: string) => {
      const product =
        products.find((item: GeoProductItem) => item.name === nextCategory) ?? null;
      const options = buildMonthOptions(product);
      setCategory(nextCategory);
      setMonth((prev: string) => {
        if (options.length === 0) return '';
        return options.includes(prev) ? prev : options[0];
      });
    },
    [products],
  );

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-metric-card]'));
    if (cards.length === 0) return;

    const visibleCodes = new Set<string>();
    const observer = new IntersectionObserver(
      (entries: IntersectionObserverEntry[]) => {
        entries.forEach((entry: IntersectionObserverEntry) => {
          const code = entry.target.getAttribute('data-metric-card');
          if (!code) return;
          if (entry.isIntersecting) visibleCodes.add(code);
          else visibleCodes.delete(code);
        });
        const topCard = cards.find((card: HTMLElement) => {
          const code = card.getAttribute('data-metric-card');
          return !!code && visibleCodes.has(code);
        });
        const topCode = topCard?.getAttribute('data-metric-card');
        if (topCode) setActiveCode(topCode);
      },
      { rootMargin: '-88px 0px -62% 0px', threshold: 0 },
    );
    cards.forEach((card: HTMLElement) => observer.observe(card));
    return () => observer.disconnect();
  }, [visibleMetrics]);

  useEffect(() => {
    const handleScroll = () => setShowBackToTop(window.scrollY > window.innerHeight);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const payload: unknown = event.data;
      if (typeof payload !== 'object' || payload === null) return;
      const message = payload as { type?: unknown; q?: unknown };
      if (message.type !== 'dict-search' || typeof message.q !== 'string') return;
      setKeyword(message.q);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const shellClass = isEmbed
    ? 'mx-auto w-full max-w-[1240px] px-4 py-4'
    : 'mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8';

  return (
    <div className="m3-page min-h-screen antialiased">
      {filteredGroups.length > 0 && (
        <MobileDirectoryBar
          groups={filteredGroups}
          activeGroupNo={activeGroupNo}
          onSelectGroup={scrollToGroup}
        />
      )}

      <div className={shellClass}>
        <h1 className="md-headline-medium text-md-on-surface">
          GEO 指标数据字典
        </h1>

        <div className="m3-card mt-6 p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-md-on-surface-variant"
                aria-hidden="true"
              />
              <Input
                aria-label="搜索指标名称或别名"
                placeholder="搜索指标名称或别名"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                className="pl-10 pr-10 md-body-medium"
              />
              {keyword && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setKeyword('')}
                  className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-md-on-surface-variant transition-colors duration-150 hover:bg-md-surface-container hover:text-md-on-surface"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={category} onValueChange={handleCategoryChange}>
                <SelectTrigger
                  aria-label="选择产品业务组"
                  className="min-w-0 basis-0 grow md-body-medium sm:w-[168px] sm:basis-auto sm:grow-0 sm:shrink-0"
                >
                  <SelectValue placeholder="全部产品组" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">全部产品组</SelectItem>
                  {products.map((product: GeoProductItem) => (
                    <SelectItem key={product.name} value={product.name}>
                      {product.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={month}
                onValueChange={setMonth}
                disabled={!category || monthOptions.length === 0}
              >
                <SelectTrigger
                  aria-label="选择月份"
                  className="min-w-0 basis-0 grow md-body-medium sm:w-[152px] sm:basis-auto sm:grow-0 sm:shrink-0"
                >
                  <SelectValue placeholder="选择月份" />
                </SelectTrigger>
                <SelectContent>
                  {monthOptions.map((option: string) => (
                    <SelectItem key={option} value={option}>
                      {toMonthLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {productsQuery.isError && (
            <div className="m3-panel mt-3 flex flex-wrap items-center gap-3 px-4 py-2 md-body-small text-md-on-surface-variant">
              <span>{resolveErrorMessage(productsQuery.error, '产品业务组加载失败')}</span>
              <button
                type="button"
                onClick={() => void productsQuery.refetch()}
                className="md-label-large font-medium text-md-primary transition-opacity duration-150 hover:opacity-80"
              >
                重试
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 lg:flex lg:items-start lg:gap-6">
          <aside className="hidden lg:sticky lg:top-6 lg:block lg:w-[248px] lg:shrink-0">
            {dictionaryQuery.isLoading ? (
              <DirectorySkeleton />
            ) : filteredGroups.length > 0 ? (
              <DirectorySidebar
                groups={filteredGroups}
                activeGroupNo={activeGroupNo}
                activeCode={activeCode}
                onSelectMetric={scrollToMetric}
                onSelectGroup={scrollToGroup}
              />
            ) : null}
          </aside>

          <main className="min-w-0 flex-1">
            {dictionaryQuery.isLoading ? (
              <MetricListSkeleton />
            ) : dictionaryQuery.isError ? (
              <div className="m3-card p-8 text-center">
                <p className="md-title-medium text-md-on-surface">
                  {resolveErrorMessage(dictionaryQuery.error, '指标字典加载失败')}
                </p>
                <p className="mt-1 md-body-small text-md-on-surface-variant">请稍后重试。</p>
                <Button
                  type="button"
                  onClick={() => void dictionaryQuery.refetch()}
                  className="mt-4"
                >
                  重新加载
                </Button>
              </div>
            ) : groups.length === 0 ? (
              <EmptyBlock title="指标字典暂无内容" hint="数据准备完成后会自动展示全部指标。" />
            ) : filteredGroups.length === 0 ? (
              <EmptyBlock
                title={`没有匹配「${keyword.trim()}」的指标`}
                hint="换个关键词，或清空搜索查看全部指标。"
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setKeyword('')}
                    className="mt-4"
                  >
                    清空搜索
                  </Button>
                }
              />
            ) : (
              <div className="space-y-8">
                {filteredGroups.map((group: MetricDicGroup) => (
                  <section
                    key={group.group_no}
                    id={`metric-group-${group.group_no}`}
                    className="scroll-mt-24"
                  >
                    <div className="mb-4 flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-md-secondary-container md-label-medium tabular-nums text-md-on-secondary-container">
                        {group.group_no}
                      </span>
                      <h2 className="md-title-large text-md-on-surface">
                        {group.group_name}
                      </h2>
                    </div>
                    <div className="space-y-4" data-ai-section-type="card-list">
                      {group.metrics.map((metric: MetricDicItem) => (
                        <MetricCard
                          key={metric.metric_code}
                          metric={metric}
                          keyword={keyword}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      {showBackToTop && (
        <button
          type="button"
          aria-label="返回顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-[var(--md-shape-lg)] bg-md-primary-container text-md-on-primary-container shadow-lg transition-shadow duration-150 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}
    </div>
  );
};

export default MetricsDictionaryPage;
