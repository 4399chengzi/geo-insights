import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, sql } from 'drizzle-orm';
import { geoDevSettings, geoPermissionGrants } from '@server/database/schema';
import {
  GEO_REPORT_CATEGORIES,
  accessAtLeast,
  type GeoCategoryAccess,
  type GeoReportAccessConfig,
  type GeoReportAccessView,
  type ResolvedAccess,
} from '@shared/api.interface';
import { resolveAccessFromGrants, type AccessGrantInput } from './access-resolve';

const ACCESS_SETTING_KEY = 'report_access';
const DEVELOPER_IDS_KEY = 'developer_user_ids';
const PERMISSION_ADMINS_KEY = 'permission_admins';

const ALL_CATEGORIES: string[] = [...GEO_REPORT_CATEGORIES];

function normalizeIdList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter((id: unknown): id is string => typeof id === 'string' && id !== ''))];
}



@Injectable()
export class ReportAccessService {
  private readonly logger = new Logger(ReportAccessService.name);

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  private async loadDeveloperIds(userId: string): Promise<string[]> {
    const [row] = await this.db
      .select({ value: geoDevSettings.value })
      .from(geoDevSettings)
      .where(sql`${geoDevSettings.key} = ${DEVELOPER_IDS_KEY}`)
      .limit(1);
    if (!row) return [];
    let ids: string[] = [];
    try {
      ids = normalizeIdList(JSON.parse(row.value));
    } catch {
      ids = [];
    }
    return userId ? ids : [];
  }

  private async loadPermissionAdminIds(): Promise<string[]> {
    const [row] = await this.db
      .select({ value: geoDevSettings.value })
      .from(geoDevSettings)
      .where(sql`${geoDevSettings.key} = ${PERMISSION_ADMINS_KEY}`)
      .limit(1);
    if (!row) return [];
    try {
      return normalizeIdList(JSON.parse(row.value));
    } catch {
      return [];
    }
  }

  private async loadUserGrants(userId: string): Promise<AccessGrantInput[]> {
    if (!userId) return [];
    const rows = await this.db
      .select({
        userId: geoPermissionGrants.userId,
        scope: geoPermissionGrants.scope,
        productId: geoPermissionGrants.productId,
        accessLevel: geoPermissionGrants.accessLevel,
      })
      .from(geoPermissionGrants)
      .where(eq(geoPermissionGrants.userId, userId));
    return rows
      .filter(
        (row): row is AccessGrantInput =>
          (row.scope === 'PRODUCT' || row.scope === 'ALL_PRODUCTS') &&
          (row.accessLevel === 'VIEW' || row.accessLevel === 'EDIT_ANALYZE'),
      )
      .map((row) => ({
        userId: row.userId,
        scope: row.scope,
        productId: row.productId,
        accessLevel: row.accessLevel,
      }));
  }

  /** 旧权限配置只读（迁移与旧只读接口用），写入已下线 */
  async getAccessConfig(): Promise<GeoReportAccessConfig> {
    const [row] = await this.db
      .select({ value: geoDevSettings.value })
      .from(geoDevSettings)
      .where(sql`${geoDevSettings.key} = ${ACCESS_SETTING_KEY}`)
      .limit(1);
    if (!row) return { leaders: [], products: {} };
    try {
      const parsed = JSON.parse(row.value) as Record<string, unknown>;
      const products: Record<string, GeoCategoryAccess> = {};
      const rawProducts = parsed.products;
      if (rawProducts && typeof rawProducts === 'object') {
        for (const [category, value] of Object.entries(
          rawProducts as Record<string, unknown>,
        )) {
          if (!ALL_CATEGORIES.includes(category)) continue;
          if (Array.isArray(value)) {
            const viewers = value.filter((id: unknown): id is string => typeof id === 'string');
            products[category] = { viewers, editors: [] };
          } else if (value && typeof value === 'object') {
            const record = value as { viewers?: unknown[]; editors?: unknown[] };
            products[category] = {
              viewers: normalizeIdList(record.viewers),
              editors: normalizeIdList(record.editors),
            };
          }
        }
      }
      return {
        leaders: normalizeIdList(parsed.leaders),
        products,
      };
    } catch {
      return { leaders: [], products: {} };
    }
  }

  /** 统一鉴权入口：返回用户对指定产品的权限级别 */
  async resolveAccess(userId: string, category: string): Promise<ResolvedAccess> {
    const [developerIds, grants] = await Promise.all([
      this.loadDeveloperIds(userId),
      this.loadUserGrants(userId),
    ]);
    return resolveAccessFromGrants(developerIds, userId, category, grants);
  }

  /** 权限管理员 = 系统管理员或 permission_admins 名单，与业务授权物理分离 */
  async isPermissionAdmin(userId: string): Promise<boolean> {
    const [developerIds, permissionAdminIds] = await Promise.all([
      this.loadDeveloperIds(userId),
      this.loadPermissionAdminIds(),
    ]);
    return developerIds.includes(userId) || permissionAdminIds.includes(userId);
  }

  /** 当前用户的完整访问视图：可见组、可编辑组、逐组级别、是否权限管理员 */
  async getAccessView(userId: string): Promise<GeoReportAccessView> {
    const [developerIds, grants, permissionAdminIds] = await Promise.all([
      this.loadDeveloperIds(userId),
      this.loadUserGrants(userId),
      this.loadPermissionAdminIds(),
    ]);
    const levels: Record<string, ResolvedAccess> = {};
    const categories: string[] = [];
    const editableCategories: string[] = [];
    for (const category of ALL_CATEGORIES) {
      const level = resolveAccessFromGrants(developerIds, userId, category, grants);
      if (level !== 'NONE') {
        levels[category] = level;
        categories.push(category);
        if (level === 'EDIT_ANALYZE') editableCategories.push(category);
      }
    }
    return {
      categories,
      editableCategories,
      levels,
      isPermissionAdmin: developerIds.includes(userId) || permissionAdminIds.includes(userId),
    };
  }

  /** 产品访问校验：VIEW 及以上放行，否则 403 FORBIDDEN_PRODUCT */
  async assertCategoryAccess(userId: string, category: string): Promise<void> {
    const level = await this.resolveAccess(userId, category);
    if (level === 'NONE') {
      this.logger.warn(`产品报告访问被拒绝: user=${userId} category=${category}`);
      throw new ForbiddenException({
        code: 'FORBIDDEN_PRODUCT',
        message: '无权限访问该产品',
      });
    }
  }

  /** 编辑/重新分析校验：EDIT_ANALYZE 才放行，VIEW 只读 */
  async assertCanEdit(userId: string, category: string): Promise<void> {
    const level = await this.resolveAccess(userId, category);
    if (!accessAtLeast(level, 'EDIT_ANALYZE')) {
      this.logger.warn(`报告编辑/重新分析被拒绝: user=${userId} category=${category}`);
      throw new ForbiddenException({
        code: 'FORBIDDEN_PRODUCT',
        message: '无编辑报告与重新分析权限',
      });
    }
  }
}
