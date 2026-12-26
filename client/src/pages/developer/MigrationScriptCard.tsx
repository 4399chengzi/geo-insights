import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { getApiErrorMessage, getDevSettings, getMigrationLogs, logDevError, runIncrementalMigration } from './api';
import type { GeoMigrationTableResult } from '@shared/api.interface';

const GROUPS: { key: 'factTables' | 'runTables' | 'dimTables'; label: string }[] = [
  { key: 'factTables', label: '事实表（按日期补缺）' },
  { key: 'runTables', label: '运行明细（按新采集运行补齐）' },
  { key: 'dimTables', label: '维表（全量替换）' },
];

const MigrationScriptCard = () => {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ['developer-settings'],
    queryFn: getDevSettings,
  });

  const runMutation = useMutation({
    mutationFn: () => runIncrementalMigration(),
    retry: false,
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error('增量迁移未成功，请查看明细');
      } else if (result.completed) {
        toast.success('增量迁移完成');
      } else {
        toast.info('本次已推进一段，进度已保存，将自动续跑');
      }
      queryClient.invalidateQueries({ queryKey: ['developer-migration-logs'] });
    },
    onError: (error) => {
      logDevError('执行增量迁移', error);
      toast.error(getApiErrorMessage(error, '增量迁移请求失败，请稍后重试'));
    },
  });

  const dbReady = Boolean(settingsQuery.data?.db?.host);

  if (settingsQuery.isLoading) {
    return (
      <Card className="m3-card shimmer-sweep">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-2 p-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  const result = runMutation.data;

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <CardTitle className="md-title-medium">数据迁移脚本</CardTitle>
        <CardDescription className="md-body-small">
          从源数据库同步全部历史数据：事实表按全部日期补齐平台缺失数据，运行明细按尚未对齐的采集运行补齐，维表全量替换；不清理历史数据。每晚 24:00 自动执行，没跑完会自动从断点续跑，也可在此手动运行。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!dbReady || runMutation.isPending} onClick={() => runMutation.mutate()}>
            {runMutation.isPending ? '迁移中…（分段续跑，请稍候）' : '立即执行增量迁移'}
          </Button>
          {!dbReady && (
            <span className="md-body-small text-md-on-surface-variant">
              请先在上方「数据库连接」保存源库配置
            </span>
          )}
          {dbReady && (
            <span className="md-body-small tabular-nums text-md-on-surface-variant">
              源库：{settingsQuery.data?.db?.host}:{settingsQuery.data?.db?.port} / {settingsQuery.data?.db?.database}
            </span>
          )}
        </div>

        {result && (
          <div className="m3-panel space-y-3 p-4" data-ai-section-type="card-list">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <Badge
                variant={result.ok ? 'default' : 'destructive'}
                className={
                  result.ok
                    ? result.completed
                      ? 'bg-success text-success-foreground hover:bg-success'
                      : 'bg-md-secondary-container text-md-on-secondary-container'
                    : undefined
                }
              >
                {!result.ok ? '未成功' : result.completed ? '成功' : '续跑中'}
              </Badge>
              <span>{result.message}</span>
              <span className="md-body-small ml-auto tabular-nums text-md-on-surface-variant">
                补齐 {result.insertedRows.toLocaleString()} 行 · 耗时{' '}
                {(result.durationMs / 1000).toFixed(1)} 秒 · 续跑 {result.segments} 段 · 全量保留
              </span>
            </p>
            {GROUPS.map((group) => {
              const items: GeoMigrationTableResult[] = result[group.key] ?? [];
              if (!items.length) return null;
              return (
                <div key={group.key}>
                  <p className="md-label-medium mb-2 text-md-on-surface-variant">{group.label}</p>
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li key={item.table} className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge
                          variant={item.ok ? 'default' : 'destructive'}
                          className={item.ok ? 'bg-success text-success-foreground hover:bg-success' : undefined}
                        >
                          {item.ok ? '成功' : '失败'}
                        </Badge>
                        <code className="font-mono">{item.table}</code>
                        <span className="md-body-small text-md-on-surface-variant">{item.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        <div>
          <p className="md-title-small mb-2">最近迁移记录</p>
          <MigrationLogs />
        </div>
      </CardContent>
    </Card>
  );
};

const MigrationLogs = () => {
  const { data: logs, isLoading, isError } = useQuery({
    queryKey: ['developer-migration-logs'],
    queryFn: getMigrationLogs,
  });
  if (isLoading) {
    return (
      <div className="shimmer-sweep space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }
  if (isError || !logs?.length) {
    return <p className="md-body-medium text-md-on-surface-variant">暂无迁移记录</p>;
  }
  return (
      <ul className="space-y-2" data-ai-section-type="card-list">
        {logs.map((log) => (
          <li
            key={log.id}
            className="m3-panel dev-hover-row flex flex-wrap items-center gap-2 px-4 py-2 md-body-medium"
          >
            <Badge
              variant={log.ok ? 'default' : 'destructive'}
              className={log.ok ? 'bg-success text-success-foreground hover:bg-success' : undefined}
            >
              {log.ok ? '成功' : '失败'}
            </Badge>
          <code className="font-mono">{log.sourceLabel}</code>
          <span className="md-body-small text-md-on-surface-variant">{log.message}</span>
          <span className="md-body-small ml-auto tabular-nums text-md-on-surface-variant">
            {new Date(log.createdAt).toLocaleString('zh-CN')}
          </span>
        </li>
      ))}
    </ul>
  );
};

export default MigrationScriptCard;
