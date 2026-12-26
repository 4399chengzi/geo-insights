import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { UserSelect } from '@client/src/components/business-ui/user-select';
import { PERMISSION_ACCESS_LEVEL_LABELS } from '@shared/api.interface';
import type { GeoUserAccessItem } from '@shared/api.interface';
import { getApiErrorMessage, logDevError } from '../api';
import { fetchUserPermissions, removeUserPermissions } from '../permissions-api';

const ROW_CLASS =
  'm3-panel flex items-center justify-between gap-3 ' +
  'px-4 py-2 md-body-medium';

const ItemSkeleton = () => (
  <div className={ROW_CLASS}>
    <Skeleton className="h-4 w-32" />
    <Skeleton className="h-5 w-16" />
  </div>
);

const UserLookupSection = () => {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['permissions-user', userId],
    queryFn: () => fetchUserPermissions(userId ?? ''),
    enabled: Boolean(userId),
  });
  const items: GeoUserAccessItem[] = data ?? [];

  const removeMutation = useMutation({
    mutationFn: (targetUserId: string) => removeUserPermissions({ userId: targetUserId }),
    retry: false,
    onSuccess: (result) => {
      toast.success(`已移除 ${result.affected} 条授权`);
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['permissions-user'] });
      void queryClient.invalidateQueries({ queryKey: ['permissions-product'] });
      void queryClient.invalidateQueries({ queryKey: ['permissions-all'] });
      void queryClient.invalidateQueries({ queryKey: ['permission-changes'] });
    },
    onError: (error) => {
      logDevError('离职移除授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  return (
    <section className="m3-panel space-y-3 p-4">
      <div>
        <h3 className="md-title-small">按人员查询</h3>
        <p className="md-body-small mt-1 text-md-on-surface-variant">
          查看某位成员当前拥有的全部授权（含全产品授权），成员离职时可一键清空。
        </p>
      </div>

      <UserSelect
        value={userId}
        onChange={setUserId}
        placeholder="搜索并选择要查询的成员"
        triggerType="search"
      />

      <div className={`space-y-2${isLoading ? ' shimmer-sweep' : ''}`}>
        {!userId ? (
          <p className="md-body-medium py-4 text-center text-md-on-surface-variant">
            选择成员后查看其全部授权
          </p>
        ) : isLoading ? (
          Array.from({ length: 3 }).map((_, index: number) => <ItemSkeleton key={index} />)
        ) : items.length === 0 ? (
          <p className="md-body-medium py-4 text-center text-md-on-surface-variant">该成员当前没有任何授权</p>
        ) : (
          items.map((item: GeoUserAccessItem) => (
            <div
              key={`${item.scope}-${item.productId ?? 'all'}`}
              className={ROW_CLASS}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="md-label-large truncate">
                  {item.scope === 'ALL_PRODUCTS' ? '全产品授权' : (item.productId ?? '—')}
                </span>
                {item.scope === 'ALL_PRODUCTS' && <Badge variant="secondary">全产品</Badge>}
              </div>
              <Badge variant={item.accessLevel === 'VIEW' ? 'secondary' : 'default'}>
                {PERMISSION_ACCESS_LEVEL_LABELS[item.accessLevel]}
              </Badge>
            </div>
          ))
        )}
      </div>

      <Button
        variant="destructive"
        size="sm"
        onClick={() => setConfirmOpen(true)}
        disabled={!userId || items.length === 0 || removeMutation.isPending}
      >
        离职移除（清空全部授权）
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认移除该成员的全部授权？</DialogTitle>
            <DialogDescription className="leading-relaxed">
              将删除该成员在所有产品组与全产品范围内的授权记录，移除后其立即失去报告查看与编辑能力，
              不可自动恢复，需要重新授权。本次操作会记入变更记录。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="m3-chip" onClick={() => setConfirmOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (userId) removeMutation.mutate(userId);
              }}
              disabled={removeMutation.isPending}
            >
              {removeMutation.isPending ? '移除中…' : '确认移除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default UserLookupSection;
