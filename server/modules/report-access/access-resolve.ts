import {
  ACCESS_LEVEL_ORDER,
  isPermissionAccessLevel,
  isPermissionScope,
  type ResolvedAccess,
} from '@shared/api.interface';

/** 鉴权计算的输入行（来自 geo_permission_grants） */
export interface AccessGrantInput {
  userId: string;
  scope: string;
  productId: string | null;
  accessLevel: string;
}

/**
 * 判定顺序：系统管理员 > 全产品授权 > 单产品授权 > 无权限。
 * 同一产品同时命中全产品与单产品授权时取更高等级，
 * 全产品 EDIT_ANALYZE 不允许被单产品 VIEW 降级（由 max 保证）。
 */
export function resolveAccessFromGrants(
  developerIds: readonly string[],
  userId: string,
  category: string,
  grants: readonly AccessGrantInput[],
): ResolvedAccess {
  if (!userId) return 'NONE';
  if (developerIds.includes(userId)) return 'EDIT_ANALYZE';
  let resolved: ResolvedAccess = 'NONE';
  for (const grant of grants) {
    if (grant.userId !== userId) continue;
    if (!isPermissionScope(grant.scope)) continue;
    if (!isPermissionAccessLevel(grant.accessLevel)) continue;
    const hit = grant.scope === 'ALL_PRODUCTS' || grant.productId === category;
    if (!hit) continue;
    if (ACCESS_LEVEL_ORDER[grant.accessLevel] > ACCESS_LEVEL_ORDER[resolved]) {
      resolved = grant.accessLevel;
    }
  }
  return resolved;
}
