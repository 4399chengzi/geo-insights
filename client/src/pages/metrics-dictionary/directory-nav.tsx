import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MetricDicGroup, MetricDicItem } from '@shared/api.interface';

interface DirectorySidebarProps {
  groups: MetricDicGroup[];
  activeGroupNo: number | null;
  activeCode: string | null;
  onSelectMetric: (metricCode: string) => void;
  onSelectGroup: (groupNo: number) => void;
}

export const DirectorySidebar = ({
  groups,
  activeGroupNo,
  activeCode,
  onSelectMetric,
  onSelectGroup,
}: DirectorySidebarProps) => {
  const [collapsed, setCollapsed] = useState<number[]>([]);

  const toggleGroup = (groupNo: number) => {
    setCollapsed((prev: number[]) =>
      prev.includes(groupNo) ? prev.filter((item: number) => item !== groupNo) : [...prev, groupNo],
    );
  };

  const handleGroupClick = (groupNo: number) => {
    setCollapsed((prev: number[]) => prev.filter((item: number) => item !== groupNo));
    onSelectGroup(groupNo);
  };

  return (
    <nav aria-label="指标目录" className="m3-card p-4">
      <p className="pb-2 md-label-medium text-md-on-surface-variant">
        目录
      </p>
      <ul className="space-y-1">
        {groups.map((group: MetricDicGroup) => {
          const isCollapsed = collapsed.includes(group.group_no);
          const isActiveGroup = activeGroupNo === group.group_no;
          return (
            <li key={group.group_no}>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleGroupClick(group.group_no)}
                  aria-current={isActiveGroup ? 'true' : undefined}
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-2 rounded-[var(--md-shape-sm)] px-2 py-2 text-left md-title-small transition-colors duration-150',
                    isActiveGroup
                      ? 'bg-md-secondary-container text-md-on-secondary-container'
                      : 'text-md-on-surface hover:bg-md-surface-container',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full md-label-medium tabular-nums',
                      isActiveGroup
                        ? 'bg-md-primary text-md-on-primary'
                        : 'bg-md-surface-container-highest text-md-on-surface-variant',
                    )}
                  >
                    {group.group_no}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{group.group_name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.group_no)}
                  aria-expanded={!isCollapsed}
                  aria-label={`${isCollapsed ? '展开' : '收起'}第 ${group.group_no} 组指标`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-md-on-surface-variant transition-colors duration-150 hover:bg-md-surface-container hover:text-md-on-surface"
                >
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 transition-transform duration-150',
                      isCollapsed && '-rotate-90',
                    )}
                  />
                </button>
              </div>
              {!isCollapsed && (
                <ul className="mb-1 ml-3 mt-1 space-y-1 border-l border-md-outline-variant pl-2">
                  {group.metrics.map((metric: MetricDicItem) => (
                    <li key={metric.metric_code}>
                      <button
                        type="button"
                        onClick={() => onSelectMetric(metric.metric_code)}
                        aria-current={activeCode === metric.metric_code ? 'true' : undefined}
                        className={cn(
                          'w-full rounded-[var(--md-shape-sm)] px-2 py-2 text-left md-body-small transition-colors duration-150',
                          activeCode === metric.metric_code
                            ? 'bg-md-secondary-container font-medium text-md-on-secondary-container'
                            : 'text-md-on-surface-variant hover:bg-md-surface-container hover:text-md-on-surface',
                        )}
                      >
                        {metric.metric_name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

interface MobileDirectoryBarProps {
  groups: MetricDicGroup[];
  activeGroupNo: number | null;
  onSelectGroup: (groupNo: number) => void;
}

export const MobileDirectoryBar = ({
  groups,
  activeGroupNo,
  onSelectGroup,
}: MobileDirectoryBarProps) => {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [edges, setEdges] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    syncEdges();
    const el = scrollRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncEdges);
      return () => window.removeEventListener('resize', syncEdges);
    }
    const observer = new ResizeObserver(syncEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncEdges, groups]);

  useEffect(() => {
    if (activeGroupNo === null) return;
    const active = scrollRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    active?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [activeGroupNo]);

  const maskImage =
    edges.left && edges.right
      ? 'linear-gradient(90deg, transparent 0, #000 20px, #000 calc(100% - 20px), transparent 100%)'
      : edges.right
        ? 'linear-gradient(90deg, #000 0, #000 calc(100% - 20px), transparent 100%)'
        : edges.left
          ? 'linear-gradient(90deg, transparent 0, #000 20px, #000 100%)'
          : undefined;

  return (
    <div className="m3-bar sticky top-0 z-30 lg:hidden">
      <nav
        ref={scrollRef}
        aria-label="指标目录"
        onScroll={syncEdges}
        style={{ maskImage, WebkitMaskImage: maskImage }}
        className="flex gap-2 overflow-x-auto px-4 py-2"
      >
        {groups.map((group: MetricDicGroup) => (
          <button
            key={group.group_no}
            type="button"
            onClick={() => onSelectGroup(group.group_no)}
            aria-current={activeGroupNo === group.group_no ? 'true' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 md-label-large transition-colors duration-150',
              activeGroupNo === group.group_no
                ? 'border-transparent bg-md-secondary-container text-md-on-secondary-container'
                : 'border-md-outline-variant bg-md-surface-container-low text-md-on-surface-variant',
            )}
          >
            <span className="tabular-nums">{group.group_no}</span>
            <span>{group.group_name}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
