import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Checkbox } from '@client/src/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { UserSelect } from '@client/src/components/business-ui/user-select';
import {
  GEO_REPORT_CATEGORIES,
  PERMISSION_ACCESS_LEVELS,
  PERMISSION_ACCESS_LEVEL_LABELS,
  isPermissionAccessLevel,
} from '@shared/api.interface';
import type { GeoProductAccessRow, PermissionAccessLevel } from '@shared/api.interface';
import { getApiErrorMessage, logDevError } from '../api';
import {
  bulkUpgradePermissions,
  fetchAllProductsPermissions,
  grantPermission,
  revokePermission,
} from '../permissions-api';

const ROW_CLASS =
  'm3-panel flex flex-wrap items-center gap-3 ' +
  'px-4 py-2';

const RowSkeleton = () => (
  <div className={ROW_CLASS}>
    <Skeleton className="size-4 rounded-[4px]" />
    <Skeleton className="h-8 w-40" />
    <Skeleton className="ml-auto h-8 w-32" />
    <Skeleton className="size-9" />
  </div>
);

const AllProductsSection = () => {
  const queryClient = useQueryClient();
  const [addUserId, setAddUserId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['permissions-all'],
    queryFn: fetchAllProductsPermissions,
  });
  const rows: GeoProductAccessRow[] = data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['permissions-all'] });
    void queryClient.invalidateQueries({ queryKey: ['permissions-product'] });
    void queryClient.invalidateQueries({ queryKey: ['permissions-user'] });
    void queryClient.invalidateQueries({ queryKey: ['permission-changes'] });
  };

  const addMutation = useMutation({
    mutationFn: (userId: string) =>
      grantPermission({ userId, scope: 'ALL_PRODUCTS', productId: null, accessLevel: 'VIEW' }),
    retry: false,
    onSuccess: () => {
      toast.success('已添加为全产品仅查看');
      setAddUserId(null);
      invalidate();
    },
    onError: (error) => {
      logDevError('添加全产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const levelMutation = useMutation({
    mutationFn: (input: { userId: string; accessLevel: PermissionAccessLevel }) =>
      grantPermission({
        userId: input.userId,
        scope: 'ALL_PRODUCTS',
        productId: null,
        accessLevel: input.accessLevel,
      }),
    retry: false,
    onSuccess: (_data, variables) => {
      toast.success(`已更新为${PERMISSION_ACCESS_LEVEL_LABELS[variables.accessLevel]}`);
      invalidate();
    },
    onError: (error) => {
      logDevError('调整全产品授权级别', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) => revokePermission({ userId, scope: 'ALL_PRODUCTS' }),
    retry: false,
    onSuccess: () => {
      toast.success('已移除该成员的全产品授权');
      invalidate();
    },
    onError: (error) => {
      logDevError('移除全产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (userIds: string[]) =>
      bulkUpgradePermissions({ userIds, scope: 'ALL_PRODUCTS' }),
    retry: false,
    onSuccess: (result) => {
      toast.success(`已将 ${result.affected} 位成员设为编辑与分析`);
      setSelectedIds([]);
      invalidate();
    },
    onError: (error) => {
      logDevError('批量升级全产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const handleAddUser = (value: string | null) => {
    setAddUserId(value);
    if (value) addMutation.mutate(value);
  };

  const handleLevelChange = (userId: string, value: string) => {
    if (!isPermissionAccessLevel(value)) return;
    levelMutation.mutate({ userId, accessLevel: value });
  };

  const toggleSelect = (userId: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...prev, userId] : prev.filter((id: string) => id !== userId),
    );
  };

  return (
    <section className="m3-panel space-y-3 p-4">
      <div>
        <h3 className="md-title-small">全产品授权</h3>
        <p className="md-body-small mt-1 text-md-on-surface-variant">
          全产品授权对全部产品组（{GEO_REPORT_CATEGORIES.join('、')}）同时生效，级别语义同上：
          仅查看只读，编辑与分析可编辑报告与触发重新分析。
        </p>
      </div>

      <div className="space-y-2">
        <p className="md-body-small text-md-on-surface-variant">添加成员（默认仅查看）</p>
        <UserSelect
          value={addUserId}
          onChange={handleAddUser}
          placeholder="搜索并选择可查看全部产品的成员"
          triggerType="search"
          disabled={addMutation.isPending}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="m3-chip"
          onClick={() => bulkMutation.mutate(selectedIds)}
          disabled={selectedIds.length === 0 || bulkMutation.isPending}
        >
          批量设为可编辑与分析
        </Button>
        <span className="md-body-small tabular-nums text-md-on-surface-variant">
          已选 {selectedIds.length} 人
        </span>
      </div>

      <div className={`space-y-2${isLoading ? ' shimmer-sweep' : ''}`}>
        {isLoading ? (
          Array.from({ length: 5 }).map((_, index: number) => <RowSkeleton key={index} />)
        ) : rows.length === 0 ? (
          <p className="md-body-medium py-6 text-center text-md-on-surface-variant">
            暂无全产品授权成员，从上方添加
          </p>
        ) : (
          rows.map((row: GeoProductAccessRow, index: number) => (
            <div
              key={row.userId}
              className={ROW_CLASS}
            >
              <Checkbox
                checked={selectedIds.includes(row.userId)}
                onCheckedChange={(checked) => toggleSelect(row.userId, checked === true)}
                aria-label={`选择第 ${index + 1} 位成员`}
              />
              <div className="min-w-0 grow basis-[150px]">
                <UserDisplay value={[row.userId]} size="small" />
              </div>
              <Select
                value={row.accessLevel}
                onValueChange={(value: string) => handleLevelChange(row.userId, value)}
              >
                <SelectTrigger className="w-36" aria-label="调整授权级别">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERMISSION_ACCESS_LEVELS.map((level: PermissionAccessLevel) => (
                    <SelectItem key={level} value={level}>
                      {PERMISSION_ACCESS_LEVEL_LABELS[level]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                aria-label="移除该成员全产品授权"
                onClick={() => revokeMutation.mutate(row.userId)}
                disabled={revokeMutation.isPending}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))
        )}
      </div>
    </section>
  );
};

export default AllProductsSection;
