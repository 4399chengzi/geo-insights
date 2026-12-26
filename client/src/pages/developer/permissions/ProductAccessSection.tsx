import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Checkbox } from '@client/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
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
  copyPermissions,
  fetchProductPermissions,
  grantPermission,
  revokePermission,
} from '../permissions-api';

const ROW_CLASS =
  'm3-panel flex flex-wrap items-center gap-3 ' +
  'px-4 py-2';

const TARGET_CLASS =
  'm3-panel dev-hover-row flex items-center gap-2 px-4 py-2 md-body-medium';

const RowSkeleton = () => (
  <div className={ROW_CLASS}>
    <Skeleton className="size-4 rounded-[4px]" />
    <Skeleton className="h-8 w-40" />
    <Skeleton className="ml-auto h-8 w-32" />
    <Skeleton className="size-9" />
  </div>
);

const ProductAccessSection = () => {
  const queryClient = useQueryClient();
  const [productId, setProductId] = useState<string>(GEO_REPORT_CATEGORIES[0]);
  const [addUserId, setAddUserId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTargets, setCopyTargets] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['permissions-product', productId],
    queryFn: () => fetchProductPermissions(productId),
  });
  const rows: GeoProductAccessRow[] = data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['permissions-product'] });
    void queryClient.invalidateQueries({ queryKey: ['permissions-user'] });
    void queryClient.invalidateQueries({ queryKey: ['permission-changes'] });
  };

  const addMutation = useMutation({
    mutationFn: (userId: string) =>
      grantPermission({ userId, scope: 'PRODUCT', productId, accessLevel: 'VIEW' }),
    retry: false,
    onSuccess: () => {
      toast.success('已添加为仅查看');
      setAddUserId(null);
      invalidate();
    },
    onError: (error) => {
      logDevError('添加产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const levelMutation = useMutation({
    mutationFn: (input: { userId: string; accessLevel: PermissionAccessLevel }) =>
      grantPermission({
        userId: input.userId,
        scope: 'PRODUCT',
        productId,
        accessLevel: input.accessLevel,
      }),
    retry: false,
    onSuccess: (_data, variables) => {
      toast.success(`已更新为${PERMISSION_ACCESS_LEVEL_LABELS[variables.accessLevel]}`);
      invalidate();
    },
    onError: (error) => {
      logDevError('调整产品授权级别', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) => revokePermission({ userId, scope: 'PRODUCT', productId }),
    retry: false,
    onSuccess: () => {
      toast.success('已移除该成员授权');
      invalidate();
    },
    onError: (error) => {
      logDevError('移除产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (userIds: string[]) =>
      bulkUpgradePermissions({ userIds, scope: 'PRODUCT', productId }),
    retry: false,
    onSuccess: (result) => {
      toast.success(`已将 ${result.affected} 位成员设为编辑与分析`);
      setSelectedIds([]);
      invalidate();
    },
    onError: (error) => {
      logDevError('批量升级产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const copyMutation = useMutation({
    mutationFn: (toProducts: string[]) => copyPermissions({ fromProduct: productId, toProducts }),
    retry: false,
    onSuccess: (result) => {
      toast.success(`已复制 ${result.affected} 条授权`);
      setCopyOpen(false);
      setCopyTargets([]);
      invalidate();
    },
    onError: (error) => {
      logDevError('复制产品授权', error);
      toast.error(getApiErrorMessage(error, '操作失败，请稍后重试'));
    },
  });

  const handleProductChange = (value: string) => {
    setProductId(value);
    setSelectedIds([]);
  };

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

  const toggleCopyTarget = (category: string, checked: boolean) => {
    setCopyTargets((prev) =>
      checked ? [...prev, category] : prev.filter((item: string) => item !== category),
    );
  };

  return (
    <section className="m3-panel space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="md-title-small">单产品授权</h3>
          <p className="md-body-small mt-1 text-md-on-surface-variant">
            仅查看=可浏览该产品报告；编辑与分析=可编辑报告、触发重新分析，自动包含查看权。
          </p>
        </div>
        <Select value={productId} onValueChange={handleProductChange}>
          <SelectTrigger className="w-40" aria-label="切换产品组">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GEO_REPORT_CATEGORIES.map((category: string) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <p className="md-body-small text-md-on-surface-variant">添加成员（默认仅查看）</p>
        <UserSelect
          value={addUserId}
          onChange={handleAddUser}
          placeholder={`搜索并选择「${productId}」的成员`}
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
        <Button size="sm" variant="outline" className="m3-chip" onClick={() => setCopyOpen(true)}>
          复制到其他产品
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
            该产品暂无授权成员，从上方添加
          </p>
        ) : (
          rows.map((row: GeoProductAccessRow, index: number) => (
            <div
              key={`${row.userId}-${row.scope}`}
              className={ROW_CLASS}
            >
              {row.inherited ? (
                <span className="w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Checkbox
                  checked={selectedIds.includes(row.userId)}
                  onCheckedChange={(checked) => toggleSelect(row.userId, checked === true)}
                  aria-label={`选择第 ${index + 1} 位成员`}
                />
              )}
              <div className="min-w-0 grow basis-[150px]">
                <UserDisplay value={[row.userId]} size="small" />
                {row.inherited && (
                  <p className="md-body-small mt-1 text-md-on-surface-variant">
                    来自全产品授权，请到全产品授权区调整
                  </p>
                )}
              </div>
              <Select
                value={row.accessLevel}
                onValueChange={(value: string) => handleLevelChange(row.userId, value)}
                disabled={row.inherited}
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
              {row.inherited ? (
                <Badge variant="secondary">全产品授权</Badge>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="移除该成员授权"
                  onClick={() => revokeMutation.mutate(row.userId)}
                  disabled={revokeMutation.isPending}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          ))
        )}
      </div>

      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>复制到其他产品</DialogTitle>
            <DialogDescription>
              把「{productId}」的成员与权限级别复制到勾选的产品，同名成员自动取较高等级。
            </DialogDescription>
          </DialogHeader>
          <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
            {GEO_REPORT_CATEGORIES.filter((category: string) => category !== productId).map(
              (category: string) => (
                <label
                  key={category}
                  className={TARGET_CLASS}
                >
                  <Checkbox
                    checked={copyTargets.includes(category)}
                    onCheckedChange={(checked) => toggleCopyTarget(category, checked === true)}
                    aria-label={`复制到 ${category}`}
                  />
                  {category}
                </label>
              ),
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" className="m3-chip" onClick={() => setCopyOpen(false)}>
              取消
            </Button>
            <Button
              onClick={() => copyMutation.mutate(copyTargets)}
              disabled={copyTargets.length === 0 || copyMutation.isPending}
            >
              {copyMutation.isPending ? '复制中…' : `确认复制（${copyTargets.length}）`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default ProductAccessSection;
