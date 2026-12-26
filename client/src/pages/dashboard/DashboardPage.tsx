import { useCallback, useEffect, type FC } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import dayjs from 'dayjs';
import GroupView from '@client/src/pages/dashboard/group/GroupView';
import HomeView from '@client/src/pages/dashboard/home/HomeView';
import RangePicker from '@client/src/pages/dashboard/components/RangePicker';
import SmoothProgressBar from '@client/src/pages/dashboard/components/SmoothProgressBar';
import {
  useDashboardMeta,
  type DashboardRange,
} from '@client/src/pages/dashboard/dashboard-api';
import { platformLabel } from '@client/src/pages/dashboard/dashboard-colors';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';

const DEFAULT_DAYS = 7;

const defaultStartOf = (windowStart: string, windowEnd: string): string => {
  const earliest = dayjs(windowStart);
  const candidate = dayjs(windowEnd).subtract(DEFAULT_DAYS - 1, 'day');
  return (candidate.isBefore(earliest) ? earliest : candidate).format('YYYY-MM-DD');
};

const DashboardSkeleton = () => (
  <div className="m3-page relative min-h-screen overflow-x-clip">
    <SmoothProgressBar />
    <div className="shimmer-sweep mx-auto max-w-[1400px] space-y-4 px-4 py-4 sm:px-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24 rounded-[4px]" />
        <Skeleton className="h-7 w-52 rounded-[4px]" />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Skeleton className="h-10 w-full rounded-[4px] sm:w-64" />
          <Skeleton className="h-10 w-full rounded-[4px] sm:w-[152px]" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,430px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-[380px] w-full rounded-[12px]" />
          <Skeleton className="h-[380px] w-full rounded-[12px]" />
        </div>
        <Skeleton className="h-[420px] w-full rounded-[12px]" />
      </div>
    </div>
  </div>
);

const DashboardPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { meta, metaError } = useDashboardMeta();

  const applyParams = useCallback(
    (patch: Record<string, string>): void => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([key, value]) => next.set(key, value));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const fallbackStart: string = meta ? defaultStartOf(meta.window.start, meta.window.end) : '';
  const fallbackEnd: string = meta ? meta.window.end : '';

  useEffect(() => {
    if (!meta) return;
    const next = new URLSearchParams(searchParams);
    let changed = false;
    const groupParam = next.get('group');
    const groupValid =
      groupParam === 'home' || meta.groups.some((item) => item.category === groupParam);
    if (!groupValid) {
      next.set('group', 'home');
      changed = true;
    }
    if (!next.get('start')) {
      next.set('start', fallbackStart);
      changed = true;
    }
    if (!next.get('end')) {
      next.set('end', fallbackEnd);
      changed = true;
    }
    if (!next.get('platform')) {
      next.set('platform', 'all');
      changed = true;
    }
    if (changed) setSearchParams(next, { replace: true });
  }, [meta, searchParams, setSearchParams, fallbackStart, fallbackEnd]);

  const handleGroupChange = useCallback(
    (category: string): void => applyParams({ group: category }),
    [applyParams],
  );

  const handleRangeChange = useCallback(
    (next: { start: string; end: string }): void =>
      applyParams({ start: next.start, end: next.end }),
    [applyParams],
  );

  const handlePlatformChange = useCallback(
    (value: string): void => applyParams({ platform: value }),
    [applyParams],
  );

  const handleRetry = useCallback((): void => {
    void queryClient.invalidateQueries({ queryKey: ['dashboard-meta'] });
  }, [queryClient]);

  if (!meta) {
    if (metaError) {
      return (
        <div className="m3-page relative min-h-screen overflow-x-clip">
          <SmoothProgressBar />
          <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
            <div className="m3-card px-6 py-8 text-center">
              <p className="md-body-large font-medium text-md-error">{metaError}</p>
              <Button className="mt-4" onClick={handleRetry}>
                重试
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return <DashboardSkeleton />;
  }

  const group: string = searchParams.get('group') ?? 'home';
  const range: DashboardRange = {
    start: searchParams.get('start') ?? fallbackStart,
    end: searchParams.get('end') ?? fallbackEnd,
    platform: searchParams.get('platform') ?? 'all',
  };

  const groupChips: { key: string; label: string }[] = [
    { key: 'home', label: '首页' },
    ...meta.groups.map((item) => ({ key: item.category, label: item.category })),
  ];

  const platformItems: { key: string; label: string }[] = [
    { key: 'all', label: '全部平台' },
    ...meta.platforms.map((platform) => ({ key: platform, label: platformLabel(platform) })),
  ];

  return (
    <div className="m3-page relative min-h-screen overflow-x-clip">
      <SmoothProgressBar />
      <header className="m3-bar relative z-20">
        <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                variant="outline"
                size="icon"
                aria-label="返回智能体平台"
                title="返回智能体平台"
                onClick={() => navigate('/')}
                className="shrink-0 rounded-full text-md-on-surface-variant"
              >
                <ArrowLeft size={18} />
              </Button>
              <div className="min-w-0">
                <h1 className="md-headline-medium text-md-on-surface">GEO 数据看板</h1>
                <p className="mt-1 md-body-small text-md-on-surface-variant">
                  基于应用数据库的 GEO 监测指标
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
              <RangePicker
                value={{ start: range.start, end: range.end }}
                min={meta.window.start}
                max={meta.window.end}
                onChange={handleRangeChange}
              />
              <Select value={range.platform} onValueChange={handlePlatformChange}>
                <SelectTrigger
                  aria-label="平台筛选"
                  className="m3-field h-10 w-full text-md-body-medium text-md-on-surface sm:w-[152px]"
                >
                  <SelectValue placeholder="全部平台" />
                </SelectTrigger>
                <SelectContent>
                  {platformItems.map((item) => (
                    <SelectItem key={item.key} value={item.key}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] space-y-4 px-4 py-4 sm:px-6">
        <div className="dashboard-chips no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
          {groupChips.map((chip) => {
            const active = group === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => handleGroupChange(chip.key)}
                className="m3-chip md-label-large h-8 shrink-0 px-4"
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {group === 'home' ? (
          <HomeView range={range} onGroupChange={handleGroupChange} />
        ) : (
          <GroupView category={group} range={range} />
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
