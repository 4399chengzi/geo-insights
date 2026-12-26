import { Suspense, lazy, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { RefreshCw } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { Image } from '@client/src/components/ui/image';
import { getAnalyticsOverview, getApiErrorMessage } from './api';

const UserTrendChart = lazy(() =>
  import('./AnalyticsCharts').then((module) => ({ default: module.UserTrendChart })),
);
const PageViewTrendChart = lazy(() =>
  import('./AnalyticsCharts').then((module) => ({ default: module.PageViewTrendChart })),
);
const LatencyTrendChart = lazy(() =>
  import('./AnalyticsCharts').then((module) => ({ default: module.LatencyTrendChart })),
);

const DAY_OPTIONS = [7, 30, 90];

const DEVICE_LABELS: Record<string, string> = { desktop: '桌面端', mobile: '移动端' };

const shortPage = (page: string): string =>
  page.replace(/^\/dashboard\/answer\/.+$/, '/dashboard/answer/…');

const shortPages = (pages: string[]): string[] => [...new Set(pages.map(shortPage))];

const formatNumber = (value: number): string => Math.round(value).toLocaleString('zh-CN');

const ChartFallback = () => <Skeleton className="h-[300px] w-full" />;

interface MetricTileProps {
  label: string;
  value: string;
  hint?: string;
}

const MetricTile = ({ label, value, hint }: MetricTileProps) => (
  <div className="m3-panel px-4 py-3">
    <p className="md-body-small text-md-on-surface-variant">{label}</p>
    <p className="md-headline-small mt-1 tabular-nums">{value}</p>
    {hint ? <p className="md-body-small mt-1 text-md-on-surface-variant">{hint}</p> : null}
  </div>
);

const OverviewSkeleton = () => (
  <div className="shimmer-sweep space-y-4">
    <Card className="m3-card">
      <CardContent className="space-y-4 p-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
        </div>
      </CardContent>
    </Card>
    <div className="grid gap-4 xl:grid-cols-2">
      {Array.from({ length: 2 }).map((_, index) => (
        <Card key={index} className="m3-card">
          <CardContent className="space-y-3 p-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-[300px] w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

const AnalyticsOverviewCard = () => {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['dev-analytics-overview', days],
    queryFn: () => getAnalyticsOverview(days),
    retry: false,
  });

  if (isLoading) return <OverviewSkeleton />;

  if (isError || !data) {
    return (
      <Card className="m3-card">
        <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
          <p className="md-title-medium">报表概览加载失败</p>
          <p className="md-body-medium text-md-on-surface-variant">
            {getApiErrorMessage(error, '请稍后重试')}
          </p>
          <Button variant="outline" size="sm" className="m3-chip" onClick={() => refetch()}>
            重试
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { summary, operations, migrations } = data;
  const maxPagePv = data.pageDistribution[0]?.pv ?? 1;
  const deviceTotal = summary.desktopViews + summary.mobileViews;
  const desktopPercent =
    deviceTotal > 0 ? Math.round((summary.desktopViews / deviceTotal) * 100) : 0;
  const mobilePercent = deviceTotal > 0 ? 100 - desktopPercent : 0;

  return (
    <div className="space-y-4">
      <Card className="m3-card">
        <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-md-outline-variant sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <CardTitle className="md-title-medium">数据概览</CardTitle>
            <CardDescription className="md-body-small">
              数据来源：应用内埋点（前端页面访问 + 服务端接口统计）与应用内操作记录，随访问实时写入、按日聚合（Asia/Shanghai），含预览与线上访问，无需人工导入。
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {DAY_OPTIONS.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={days === option ? 'default' : 'outline'}
                className={days === option ? undefined : 'm3-chip'}
                onClick={() => setDays(option)}
              >
                近 {option} 天
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="m3-chip"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw aria-hidden="true" />
              刷新
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <p className="md-body-small tabular-nums text-md-on-surface-variant">
            {data.updatedAt
              ? `埋点数据更新至 ${dayjs(data.updatedAt).format('YYYY-MM-DD HH:mm')}`
              : '暂无埋点数据'}
            {data.dataStart && data.dataEnd
              ? ` · 数据范围 ${data.dataStart} ~ ${data.dataEnd}`
              : ''}
          </p>
          {data.dataStart ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <MetricTile
                label="页面访问量"
                value={formatNumber(summary.pageViews)}
                hint={`桌面 ${formatNumber(summary.desktopViews)} · 移动 ${formatNumber(summary.mobileViews)}`}
              />
              <MetricTile
                label="活跃用户"
                value={formatNumber(summary.activeUsers)}
                hint="最新有数据的一天"
              />
              <MetricTile
                label="新增用户"
                value={formatNumber(summary.newUsers)}
                hint={`近 ${data.days} 天合计`}
              />
              <MetricTile
                label="累计用户"
                value={formatNumber(summary.totalUsers)}
                hint="截至最新数据日"
              />
              <MetricTile
                label="接口请求量"
                value={formatNumber(summary.requests)}
                hint={`错误 ${formatNumber(summary.errors)} 次`}
              />
              <MetricTile
                label="错误率"
                value={`${summary.errorRate}%`}
                hint={`区间 P99 ${summary.p99LatencyMs}ms`}
              />
            </div>
          ) : (
            <p className="md-body-medium py-6 text-center text-md-on-surface-variant">
              暂无埋点数据，打开应用任意页面后会自动生成
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="m3-card">
          <CardHeader className="flex flex-col gap-1">
            <CardTitle className="md-title-medium">用户数趋势</CardTitle>
            <CardDescription className="md-body-small">
              活跃用户与新增用户看左轴，累计用户看右轴
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.userTrend.length ? (
              <Suspense fallback={<ChartFallback />}>
                <UserTrendChart userTrend={data.userTrend} />
              </Suspense>
            ) : (
              <p className="md-body-medium py-12 text-center text-md-on-surface-variant">暂无用户数据</p>
            )}
          </CardContent>
        </Card>

        <Card className="m3-card">
          <CardHeader className="flex flex-col gap-1">
            <CardTitle className="md-title-medium">页面访问趋势</CardTitle>
            <CardDescription className="md-body-small">按日访问量，桌面端与移动端堆叠</CardDescription>
          </CardHeader>
          <CardContent>
            {data.pageViewTrend.length ? (
              <Suspense fallback={<ChartFallback />}>
                <PageViewTrendChart pageViewTrend={data.pageViewTrend} />
              </Suspense>
            ) : (
              <p className="md-body-medium py-12 text-center text-md-on-surface-variant">暂无访问数据</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="m3-card">
        <CardHeader className="flex flex-col gap-1">
          <CardTitle className="md-title-medium">页面访问分布</CardTitle>
          <CardDescription className="md-body-small">
            近 {data.days} 天各页面的访问次数与访问人数，按访问次数降序
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.pageDistribution.length ? (
            data.pageDistribution.map((item) => (
              <div key={item.page} className="m3-panel space-y-1 px-4 py-2">
                <div className="md-body-medium flex items-center justify-between gap-4">
                  <span className="min-w-0 truncate" title={item.page}>
                    {item.page}
                  </span>
                  <span className="shrink-0 tabular-nums text-md-on-surface-variant">
                    {formatNumber(item.pv)} 次 · {item.users} 人
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-md-surface-container-high">
                  <div
                    className="h-full rounded-full bg-md-primary"
                    style={{ width: `${Math.max(2, Math.round((item.pv / maxPagePv) * 100))}%` }}
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="md-body-medium py-6 text-center text-md-on-surface-variant">
              暂无页面访问记录
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="m3-card">
        <CardHeader className="flex flex-col gap-1">
          <CardTitle className="md-title-medium">访问成员</CardTitle>
          <CardDescription className="md-body-small">
            近 {data.days} 天访问过应用的成员，按应用内页面访问埋点里的登录用户统计，实时写入；访问数为页面访问次数
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.visitors.length ? (
            <>
              <p className="md-body-small text-md-on-surface-variant">共 {data.visitors.length} 人</p>
              {data.visitors.map((visitor) => (
                <div
                  key={visitor.userId}
                  className="m3-panel flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 md-body-medium"
                >
                  <div className="flex w-44 shrink-0 items-center gap-2">
                    {visitor.avatar ? (
                      <Image
                        src={visitor.avatar}
                        alt={`${visitor.userName || '成员'}的头像`}
                        width={24}
                        height={24}
                        className="size-6 shrink-0 rounded-full object-cover"
                      />
                    ) : null}
                    <span className="md-label-large min-w-0 truncate">
                      {visitor.userName || '未识别成员'}
                    </span>
                  </div>
                  <span className="md-body-small tabular-nums text-md-on-surface-variant">
                    首次 {visitor.firstSeen} · 最近 {visitor.lastSeen}
                  </span>
                  <span className="md-body-small tabular-nums text-md-on-surface-variant">
                    访问 {visitor.activeDays} 天
                  </span>
                  <span className="md-body-small tabular-nums text-md-on-surface-variant">
                    页面访问 {formatNumber(visitor.pv)} 次
                  </span>
                  {visitor.devices.map((device) => (
                    <span
                      key={device}
                      className="md-label-medium rounded-full bg-md-secondary-container px-2 py-0.5 text-md-on-secondary-container"
                    >
                      {DEVICE_LABELS[device] ?? device}
                    </span>
                  ))}
                  <span
                    className="md-body-small min-w-0 flex-1 truncate text-md-on-surface-variant"
                    title={shortPages(visitor.pages).join('、')}
                  >
                    页面：{shortPages(visitor.pages).join('、')}
                  </span>
                </div>
              ))}
            </>
          ) : (
            <p className="md-body-medium py-6 text-center text-md-on-surface-variant">暂无访问记录</p>
          )}
        </CardContent>
      </Card>

      <Card className="m3-card">
        <CardHeader className="flex flex-col gap-1">
          <CardTitle className="md-title-medium">运营分析</CardTitle>
          <CardDescription className="md-body-small">
            用户与终端构成、接口健康度、应用内运营动作（近 {data.days} 天）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="m3-panel space-y-3 p-4">
              <p className="md-title-small">用户与终端</p>
              <div className="space-y-2">
                <div className="md-body-small flex items-center justify-between">
                  <span className="text-md-on-surface-variant">桌面端访问</span>
                  <span className="tabular-nums">
                    {formatNumber(summary.desktopViews)} 次 · {desktopPercent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-md-surface-container-high">
                  <div
                    className="h-full rounded-full bg-md-primary"
                    style={{ width: `${desktopPercent}%` }}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="md-body-small flex items-center justify-between">
                  <span className="text-md-on-surface-variant">移动端访问</span>
                  <span className="tabular-nums">
                    {formatNumber(summary.mobileViews)} 次 · {mobilePercent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-md-surface-container-high">
                  <div
                    className="h-full rounded-full bg-md-secondary"
                    style={{ width: `${mobilePercent}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div>
                  <p className="md-body-small text-md-on-surface-variant">累计用户</p>
                  <p className="md-title-medium tabular-nums">
                    {formatNumber(summary.totalUsers)}
                  </p>
                </div>
                <div>
                  <p className="md-body-small text-md-on-surface-variant">最新活跃</p>
                  <p className="md-title-medium tabular-nums">
                    {formatNumber(summary.activeUsers)}
                  </p>
                </div>
                <div>
                  <p className="md-body-small text-md-on-surface-variant">区间新增</p>
                  <p className="md-title-medium tabular-nums">
                    {formatNumber(summary.newUsers)}
                  </p>
                </div>
              </div>
            </div>

            <div className="m3-panel space-y-3 p-4">
              <p className="md-title-small">接口健康</p>
              <div className="grid grid-cols-2 gap-2 md-body-medium">
                <div>
                  <p className="md-body-small text-md-on-surface-variant">请求量</p>
                  <p className="tabular-nums">{formatNumber(summary.requests)}</p>
                </div>
                <div>
                  <p className="md-body-small text-md-on-surface-variant">错误数</p>
                  <p className="tabular-nums">
                    {formatNumber(summary.errors)}（{summary.errorRate}%）
                  </p>
                </div>
                <div>
                  <p className="md-body-small text-md-on-surface-variant">区间 P50</p>
                  <p className="tabular-nums">{summary.p50LatencyMs}ms</p>
                </div>
                <div>
                  <p className="md-body-small text-md-on-surface-variant">区间 P99</p>
                  <p className="tabular-nums">{summary.p99LatencyMs}ms</p>
                </div>
              </div>
              <p className="md-body-small text-md-on-surface-variant">
                P50 / P99 按接口耗时分桶估算
              </p>
              {data.latencyTrend.length ? (
                <Suspense fallback={<ChartFallback />}>
                  <LatencyTrendChart latencyTrend={data.latencyTrend} />
                </Suspense>
              ) : (
                <p className="md-body-small py-8 text-center text-md-on-surface-variant">暂无延迟数据</p>
              )}
            </div>

            <div className="m3-panel space-y-3 p-4">
              <p className="md-title-small">应用内运营</p>
              <p className="md-body-small tabular-nums text-md-on-surface-variant">
                近 {data.days} 天共 {formatNumber(operations.total)} 次操作
              </p>
              {operations.byAction.length ? (
                <ul className="space-y-2">
                  {operations.byAction.map((item) => (
                    <li key={item.action} className="md-body-medium flex items-center justify-between">
                      <span>{item.label}</span>
                      <span className="tabular-nums text-md-on-surface-variant">{item.count} 次</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="md-body-small text-md-on-surface-variant">暂无操作记录</p>
              )}
              {operations.topUsers.length ? (
                <div className="space-y-2 border-t border-md-outline-variant pt-3">
                  <p className="md-body-small text-md-on-surface-variant">操作最多的成员</p>
                  {operations.topUsers.map((user) => (
                    <div
                      key={user.userId}
                      className="md-body-medium flex items-center justify-between gap-2"
                    >
                      <span className="min-w-0 truncate">{user.userName || user.userId}</span>
                      <span className="shrink-0 tabular-nums text-md-on-surface-variant">
                        {user.count} 次
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="m3-panel space-y-2 p-4">
            <p className="md-title-small">最近数据迁移</p>
            {migrations.length ? (
              migrations.map((item, index) => (
                <div
                  key={`${item.createdAt}-${index}`}
                  className="md-body-medium flex flex-wrap items-center gap-2"
                >
                  <span className="md-body-small w-40 shrink-0 font-mono tabular-nums text-md-on-surface-variant">
                    {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                  </span>
                  <span
                    className={`md-label-medium rounded-full px-2 py-0.5 ${
                      item.ok
                        ? 'bg-md-secondary-container text-md-on-secondary-container'
                        : 'bg-md-error-container text-md-on-error-container'
                    }`}
                  >
                    {item.ok ? '完成' : '未完成'}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-md-on-surface-variant" title={item.message}>
                    {item.message}
                  </span>
                </div>
              ))
            ) : (
              <p className="md-body-small text-md-on-surface-variant">暂无迁移记录</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AnalyticsOverviewCard;
