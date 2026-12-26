import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  GeoPermissionBulkUpgradeRequest,
  GeoPermissionChange,
  GeoPermissionCopyRequest,
  GeoPermissionGrant,
  GeoPermissionGrantRequest,
  GeoPermissionMutationResult,
  GeoPermissionRemoveUserRequest,
  GeoPermissionRevokeRequest,
  GeoProductAccessRow,
  GeoReportAccessView,
  GeoUserAccessItem,
} from '@shared/api.interface';

/** 当前用户权限视图：可见组、可编辑组、逐组级别与是否权限管理员 */
export async function fetchAccessView(): Promise<GeoReportAccessView> {
  const response = await axiosForBackend.get('/api/geo-report/access');
  return response.data;
}

/** 单产品授权名单：直接授权行在前，全产品继承行在后 */
export async function fetchProductPermissions(productId: string): Promise<GeoProductAccessRow[]> {
  const response = await axiosForBackend.get('/api/permissions', { params: { productId } });
  return response.data?.items ?? [];
}

/** 全产品授权名单（全部为 scope=ALL_PRODUCTS 的直接授权） */
export async function fetchAllProductsPermissions(): Promise<GeoProductAccessRow[]> {
  const response = await axiosForBackend.get('/api/permissions');
  return response.data?.items ?? [];
}

/** 某成员的全部授权（ALL_PRODUCTS 行在最前） */
export async function fetchUserPermissions(userId: string): Promise<GeoUserAccessItem[]> {
  const response = await axiosForBackend.get('/api/permissions', { params: { userId } });
  return response.data?.items ?? [];
}

/** 授权：已有记录则调整级别 */
export async function grantPermission(
  body: GeoPermissionGrantRequest,
): Promise<GeoPermissionGrant> {
  const response = await axiosForBackend.post('/api/permissions/grant', body);
  return response.data;
}

export async function revokePermission(
  body: GeoPermissionRevokeRequest,
): Promise<GeoPermissionMutationResult> {
  const response = await axiosForBackend.post('/api/permissions/revoke', body);
  return response.data;
}

/** 复制当前产品成员与级别到多个目标产品（同名成员取较高等级） */
export async function copyPermissions(
  body: GeoPermissionCopyRequest,
): Promise<GeoPermissionMutationResult> {
  const response = await axiosForBackend.post('/api/permissions/copy', body);
  return response.data;
}

/** 批量升级：勾选成员统一设为 EDIT_ANALYZE */
export async function bulkUpgradePermissions(
  body: GeoPermissionBulkUpgradeRequest,
): Promise<GeoPermissionMutationResult> {
  const response = await axiosForBackend.post('/api/permissions/bulk-upgrade', body);
  return response.data;
}

/** 离职移除：删除该成员全部授权（含 ALL_PRODUCTS） */
export async function removeUserPermissions(
  body: GeoPermissionRemoveUserRequest,
): Promise<GeoPermissionMutationResult> {
  const response = await axiosForBackend.post('/api/permissions/remove-user', body);
  return response.data;
}

export async function fetchPermissionChanges(limit = 100): Promise<GeoPermissionChange[]> {
  const response = await axiosForBackend.get('/api/permissions/changes', { params: { limit } });
  return response.data?.items ?? [];
}
