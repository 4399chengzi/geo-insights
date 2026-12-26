import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { RefreshCw } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { GEO_OPERATION_ACTION_LABELS } from '@shared/api.interface';
import type { GeoOperationLog } from '@shared/api.interface';
import { getOperationLogs } from './api';

const OperationLogCard = () => {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['operation-logs'],
    queryFn: () => getOperationLogs(100),
  });
  const items: GeoOperationLog[] = data ?? [];

  return (
    <Card className="m3-card">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-md-outline-variant sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <CardTitle className="md-title-medium">操作日志</CardTitle>
          <CardDescription className="md-body-small">
            谁在什么时间做了什么：权限变更、重新分析、编辑报告、AI 报告落库均有留痕（最近 100 条）。
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" className="m3-chip" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw aria-hidden="true" />
          刷新
        </Button>
      </CardHeader>
      <CardContent className={`space-y-3 pt-4${isLoading ? ' shimmer-sweep' : ''}`}>
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))
        ) : items.length === 0 ? (
          <p className="md-body-medium py-4 text-center text-md-on-surface-variant">暂无操作记录</p>
        ) : (
          items.map((log) => (
            <div
              key={log.id}
              className="m3-panel dev-hover-row flex flex-wrap items-center gap-2 px-4 py-2 md-body-medium"
            >
              <span className="md-body-small w-44 shrink-0 font-mono tabular-nums text-md-on-surface-variant">
                {dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </span>
              <span className="md-label-large">{log.userName || log.userId}</span>
              <span className="md-label-medium rounded-full bg-md-secondary-container px-2 py-0.5 text-md-on-secondary-container">
                {GEO_OPERATION_ACTION_LABELS[log.action]}
              </span>
              {log.category ? (
                <span className="text-md-on-surface-variant">{log.category}</span>
              ) : null}
              {log.detail ? (
                <span className="min-w-0 flex-1 truncate text-md-on-surface-variant" title={log.detail}>
                  {log.detail}
                </span>
              ) : null}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
};

export default OperationLogCard;
