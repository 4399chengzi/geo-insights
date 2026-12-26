import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { RotateCw } from 'lucide-react';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import {
  GEO_PERMISSION_CHANGE_ACTION_LABELS,
  PERMISSION_ACCESS_LEVEL_LABELS,
} from '@shared/api.interface';
import type { GeoPermissionChange } from '@shared/api.interface';
import { fetchPermissionChanges } from '../permissions-api';

const describeChange = (change: GeoPermissionChange): string => {
  const oldLabel = change.oldLevel ? PERMISSION_ACCESS_LEVEL_LABELS[change.oldLevel] : '无';
  const newLabel = change.newLevel ? PERMISSION_ACCESS_LEVEL_LABELS[change.newLevel] : '无';
  const scopeLabel =
    change.scope === 'ALL_PRODUCTS' ? '（全产品）' : `（${change.productId ?? '单产品'}）`;
  return `${oldLabel} → ${newLabel}${scopeLabel}`;
};

const ROW_CLASS =
  'm3-panel flex flex-wrap items-center gap-2 ' +
  'px-4 py-2 md-body-medium';

const ChangeRowSkeleton = () => (
  <div className={ROW_CLASS}>
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-5 w-16" />
    <Skeleton className="h-6 w-24" />
    <Skeleton className="h-6 w-24" />
    <Skeleton className="ml-auto h-4 w-40" />
  </div>
);

const PermissionChangesCard = () => {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['permission-changes'],
    queryFn: () => fetchPermissionChanges(100),
  });
  const items: GeoPermissionChange[] = data ?? [];

  return (
    <section className="m3-panel space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="md-title-small">变更记录</h3>
          <p className="md-body-small mt-1 text-md-on-surface-variant">
            谁把谁的权限从什么改成了什么，最近 100 条，按时间倒序。
          </p>
        </div>
        <Button
          variant="outline"
          size="icon"
          className="m3-chip"
          aria-label="刷新变更记录"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RotateCw className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className={`space-y-2${isLoading ? ' shimmer-sweep' : ''}`}>
        {isLoading ? (
          Array.from({ length: 5 }).map((_, index: number) => <ChangeRowSkeleton key={index} />)
        ) : items.length === 0 ? (
          <p className="md-body-medium py-6 text-center text-md-on-surface-variant">暂无变更记录</p>
        ) : (
          items.map((change: GeoPermissionChange) => (
            <div
              key={change.id}
              className={ROW_CLASS}
            >
              <span className="md-body-small w-36 shrink-0 font-mono tabular-nums text-md-on-surface-variant">
                {dayjs(change.createdAt).format('YYYY-MM-DD HH:mm')}
              </span>
              <Badge>{GEO_PERMISSION_CHANGE_ACTION_LABELS[change.action]}</Badge>
              <div className="flex items-center gap-2">
                <span className="md-body-small text-md-on-surface-variant">操作人</span>
                <UserDisplay value={[change.operatorUserId]} size="small" />
              </div>
              <div className="flex items-center gap-2">
                <span className="md-body-small text-md-on-surface-variant">目标成员</span>
                <UserDisplay value={[change.targetUserId]} size="small" />
              </div>
              <span className="md-body-small min-w-0 flex-1 text-md-on-surface-variant">
                {describeChange(change)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
};

export default PermissionChangesCard;
