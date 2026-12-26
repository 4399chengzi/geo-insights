import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import {
  geoPermissionChanges,
  geoPermissionGrants,
} from '@server/database/schema';
import {
  ACCESS_LEVEL_ORDER,
  GEO_REPORT_CATEGORIES,
  PERMISSION_SCOPES,
  type GeoPermissionChangeAction,
  type GeoPermissionChange,
  type GeoPermissionGrantRequest,
  type GeoPermissionGrant,
  type GeoPermissionMigrateResult,
  type GeoPermissionMutationResult,
  type GeoPermissionRevokeRequest,
  type GeoProductAccessRow,
  type GeoPermissionCopyRequest,
  type GeoPermissionBulkUpgradeRequest,
  type GeoUserAccessItem,
  type PermissionAccessLevel,
  type PermissionScope,
} from '@shared/api.interface';
import { ReportAccessService } from './report-access.service';

const ALL_CATEGORIES: string[] = [...GEO_REPORT_CATEGORIES];

type GrantRow = {
  id: string;
  userId: string;
  scope: string;
  productId: string | null;
  accessLevel: string;
  grantedBy: string | null;
  grantedAt: Date;
};

function toGrant(row: GrantRow): GeoPermissionGrant {
  return {
    id: row.id,
    userId: row.userId,
    scope: row.scope as PermissionScope,
    productId: row.productId,
    accessLevel: row.accessLevel as PermissionAccessLevel,
    grantedBy: row.grantedBy,
    grantedAt: row.grantedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const record = current as { code?: unknown; cause?: unknown };
    if (record.code === '23505') return true;
    current = record.cause;
  }
  return false;
}

@Injectable()
export class PermissionsService {
  private readonly logger = new Logger(PermissionsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly reportAccess: ReportAccessService,
  ) {}

  private assertProductCategory(productId: string): string {
    if (!ALL_CATEGORIES.includes(productId)) {
      throw new BadRequestException(`未知的产品组：${productId}`);
    }
    return productId;
  }

  private async findGrant(
    userId: string,
    scope: PermissionScope,
    productId: string | null,
  ): Promise<GrantRow | undefined> {
    const conditions = [
      eq(geoPermissionGrants.userId, userId),
      eq(geoPermissionGrants.scope, scope),
    ];
    if (scope === 'ALL_PRODUCTS' || productId === null) {
      conditions.push(isNull(geoPermissionGrants.productId));
    } else {
      conditions.push(eq(geoPermissionGrants.productId, productId));
    }
    const [row] = await this.db
      .select()
      .from(geoPermissionGrants)
      .where(and(...conditions))
      .limit(1);
    return row as GrantRow | undefined;
  }

  private async insertGrant(
    userId: string,
    scope: PermissionScope,
    productId: string | null,
    accessLevel: PermissionAccessLevel,
    operatorUserId: string,
  ): Promise<GrantRow> {
    try {
      const [row] = await this.db
        .insert(geoPermissionGrants)
        .values({
          userId,
          scope,
          productId,
          accessLevel,
          grantedBy: operatorUserId,
        })
        .returning();
      return row as GrantRow;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('该成员在此范围的授权已存在，请刷新后重试');
      }
      throw error;
    }
  }

  private async recordChange(params: {
    operatorUserId: string;
    targetUserId: string;
    scope: PermissionScope;
    productId: string | null;
    oldLevel: PermissionAccessLevel | null;
    newLevel: PermissionAccessLevel | null;
    action: GeoPermissionChangeAction;
  }): Promise<void> {
    try {
      await this.db.insert(geoPermissionChanges).values({
        operatorUserId: params.operatorUserId,
        targetUserId: params.targetUserId,
        scope: params.scope,
        productId: params.productId,
        oldLevel: params.oldLevel,
        newLevel: params.newLevel,
        action: params.action,
      });
    } catch (error) {
      this.logger.warn(
        `权限变更记录写入失败（不阻断主操作）：${JSON.stringify(params)} ${String(error)}`,
      );
    }
  }

  /** 新增或调整授权：新增默认入口（前端添加成员即 grant VIEW），已有记录则调整级别 */
  async grant(
    operatorUserId: string,
    request: GeoPermissionGrantRequest,
  ): Promise<GeoPermissionGrant> {
    const userId = request.userId.trim();
    if (!userId) throw new BadRequestException('user_id 不能为空');
    const scope = request.scope;
    if (!(PERMISSION_SCOPES as readonly string[]).includes(scope)) {
      throw new BadRequestException('scope 取值非法');
    }
    const productId =
      scope === 'PRODUCT'
        ? this.assertProductCategory(String(request.productId ?? ''))
        : null;
    const accessLevel = request.accessLevel;

    const existing = await this.findGrant(userId, scope, productId);
    if (!existing) {
      const row = await this.insertGrant(userId, scope, productId, accessLevel, operatorUserId);
      await this.recordChange({
        operatorUserId,
        targetUserId: userId,
        scope,
        productId,
        oldLevel: null,
        newLevel: accessLevel,
        action: 'grant',
      });
      return toGrant(row);
    }
    if (existing.accessLevel === accessLevel) {
      return toGrant(existing);
    }
    const [row] = await this.db
      .update(geoPermissionGrants)
      .set({
        accessLevel,
        grantedBy: operatorUserId,
        grantedAt: new Date(),
      })
      .where(eq(geoPermissionGrants.id, existing.id))
      .returning();
    await this.recordChange({
      operatorUserId,
      targetUserId: userId,
      scope,
      productId,
      oldLevel: existing.accessLevel as PermissionAccessLevel,
      newLevel: accessLevel,
      action: 'change',
    });
    return toGrant(row as GrantRow);
  }

  /** 移除一条授权：查看/编辑/分析同时取消（单名单模型） */
  async revoke(
    operatorUserId: string,
    request: GeoPermissionRevokeRequest,
  ): Promise<GeoPermissionMutationResult> {
    const userId = request.userId.trim();
    if (!userId) throw new BadRequestException('user_id 不能为空');
    const scope = request.scope;
    const productId =
      scope === 'PRODUCT'
        ? this.assertProductCategory(String(request.productId ?? ''))
        : null;

    const existing = await this.findGrant(userId, scope, productId);
    if (!existing) return { affected: 0 };
    await this.db.delete(geoPermissionGrants).where(eq(geoPermissionGrants.id, existing.id));
    await this.recordChange({
      operatorUserId,
      targetUserId: userId,
      scope,
      productId,
      oldLevel: existing.accessLevel as PermissionAccessLevel,
      newLevel: null,
      action: 'revoke',
    });
    return { affected: 1 };
  }

  /** 按产品查看授权列表（product_id 省略时为全产品授权列表） */
  async listByProduct(productId: string | undefined): Promise<{ items: GeoProductAccessRow[] }> {
    if (!productId) {
      const rows = await this.db
        .select()
        .from(geoPermissionGrants)
        .where(eq(geoPermissionGrants.scope, 'ALL_PRODUCTS'))
        .orderBy(desc(geoPermissionGrants.grantedAt));
      return {
        items: (rows as GrantRow[]).map((row) => ({
          userId: row.userId,
          scope: row.scope as PermissionScope,
          productId: row.productId,
          accessLevel: row.accessLevel as PermissionAccessLevel,
          inherited: false,
          grantedAt: row.grantedAt.toISOString(),
        })),
      };
    }

    this.assertProductCategory(productId);
    const rows = await this.db
      .select()
      .from(geoPermissionGrants)
      .where(eq(geoPermissionGrants.productId, productId))
      .orderBy(desc(geoPermissionGrants.grantedAt));
    const allRows = await this.db
      .select()
      .from(geoPermissionGrants)
      .where(eq(geoPermissionGrants.scope, 'ALL_PRODUCTS'))
      .orderBy(desc(geoPermissionGrants.grantedAt));
    const direct = (rows as GrantRow[]).map((row) => ({
      userId: row.userId,
      scope: row.scope as PermissionScope,
      productId: row.productId,
      accessLevel: row.accessLevel as PermissionAccessLevel,
      inherited: false,
      grantedAt: row.grantedAt.toISOString(),
    }));
    const inherited = (allRows as GrantRow[]).map((row) => ({
      userId: row.userId,
      scope: row.scope as PermissionScope,
      productId: row.productId,
      accessLevel: row.accessLevel as PermissionAccessLevel,
      inherited: true,
      grantedAt: row.grantedAt.toISOString(),
    }));
    return { items: [...direct, ...inherited] };
  }

  /** 按人员查看：一个人能访问的全部产品及级别（全产品授权单列在前） */
  async listByUser(userId: string): Promise<{ userId: string; items: GeoUserAccessItem[] }> {
    const rows = await this.db
      .select()
      .from(geoPermissionGrants)
      .where(eq(geoPermissionGrants.userId, userId))
      .orderBy(desc(geoPermissionGrants.grantedAt));
    const items = (rows as GrantRow[]).map((row) => ({
      scope: row.scope as PermissionScope,
      productId: row.productId,
      accessLevel: row.accessLevel as PermissionAccessLevel,
      grantedAt: row.grantedAt.toISOString(),
    }));
    items.sort((a: GeoUserAccessItem, b: GeoUserAccessItem) => {
      const aAll = a.scope === 'ALL_PRODUCTS' ? 0 : 1;
      const bAll = b.scope === 'ALL_PRODUCTS' ? 0 : 1;
      return aAll - bAll;
    });
    return { userId, items };
  }

  /** 复制当前产品人员与级别到多个目标产品，同名成员取较高等级 */
  async copyPermissions(
    operatorUserId: string,
    request: GeoPermissionCopyRequest,
  ): Promise<GeoPermissionMutationResult> {
    const fromProduct = this.assertProductCategory(request.fromProduct);
    const toProducts = [...new Set(request.toProducts)]
      .map((product: string) => this.assertProductCategory(product))
      .filter((product: string) => product !== fromProduct);
    if (toProducts.length === 0) {
      throw new BadRequestException('请至少选择一个目标产品');
    }

    const sourceRows = (await this.db
      .select()
      .from(geoPermissionGrants)
      .where(
        and(
          eq(geoPermissionGrants.scope, 'PRODUCT'),
          eq(geoPermissionGrants.productId, fromProduct),
        ),
      )) as GrantRow[];
    if (sourceRows.length === 0) {
      return { affected: 0 };
    }

    let affected = 0;
    for (const target of toProducts) {
      for (const source of sourceRows) {
        const existing = await this.findGrant(source.userId, 'PRODUCT', target);
        if (!existing) {
          await this.insertGrant(
            source.userId,
            'PRODUCT',
            target,
            source.accessLevel as PermissionAccessLevel,
            operatorUserId,
          );
          await this.recordChange({
            operatorUserId,
            targetUserId: source.userId,
            scope: 'PRODUCT',
            productId: target,
            oldLevel: null,
            newLevel: source.accessLevel as PermissionAccessLevel,
            action: 'copy',
          });
          affected += 1;
        } else if (
          ACCESS_LEVEL_ORDER[existing.accessLevel as PermissionAccessLevel] <
          ACCESS_LEVEL_ORDER[source.accessLevel as PermissionAccessLevel]
        ) {
          await this.db
            .update(geoPermissionGrants)
            .set({ accessLevel: source.accessLevel, grantedBy: operatorUserId })
            .where(eq(geoPermissionGrants.id, existing.id));
          await this.recordChange({
            operatorUserId,
            targetUserId: source.userId,
            scope: 'PRODUCT',
            productId: target,
            oldLevel: existing.accessLevel as PermissionAccessLevel,
            newLevel: source.accessLevel as PermissionAccessLevel,
            action: 'copy',
          });
          affected += 1;
        }
      }
    }
    return { affected };
  }

  /** 批量升级：勾选成员一键设为 EDIT_ANALYZE */
  async bulkUpgrade(
    operatorUserId: string,
    request: GeoPermissionBulkUpgradeRequest,
  ): Promise<GeoPermissionMutationResult> {
    const scope = request.scope;
    const productId =
      scope === 'PRODUCT'
        ? this.assertProductCategory(String(request.productId ?? ''))
        : null;
    const userIds = [...new Set(request.userIds.map((id: string) => id.trim()).filter(Boolean))];
    if (userIds.length === 0) {
      throw new BadRequestException('请至少选择一名成员');
    }

    let affected = 0;
    for (const userId of userIds) {
      const existing = await this.findGrant(userId, scope, productId);
      if (!existing) {
        await this.insertGrant(userId, scope, productId, 'EDIT_ANALYZE', operatorUserId);
        await this.recordChange({
          operatorUserId,
          targetUserId: userId,
          scope,
          productId,
          oldLevel: null,
          newLevel: 'EDIT_ANALYZE',
          action: 'bulk_upgrade',
        });
        affected += 1;
      } else if (existing.accessLevel === 'VIEW') {
        await this.db
          .update(geoPermissionGrants)
          .set({ accessLevel: 'EDIT_ANALYZE', grantedBy: operatorUserId })
          .where(eq(geoPermissionGrants.id, existing.id));
        await this.recordChange({
          operatorUserId,
          targetUserId: userId,
          scope,
          productId,
          oldLevel: 'VIEW',
          newLevel: 'EDIT_ANALYZE',
          action: 'bulk_upgrade',
        });
        affected += 1;
      }
    }
    return { affected };
  }

  /** 离职一键移除：从所有授权记录（含 ALL_PRODUCTS）中删除 */
  async removeUser(
    operatorUserId: string,
    userId: string,
  ): Promise<GeoPermissionMutationResult> {
    const normalized = userId.trim();
    if (!normalized) throw new BadRequestException('user_id 不能为空');
    const rows = (await this.db
      .select()
      .from(geoPermissionGrants)
      .where(eq(geoPermissionGrants.userId, normalized))) as GrantRow[];
    if (rows.length === 0) return { affected: 0 };
    await this.db.delete(geoPermissionGrants).where(eq(geoPermissionGrants.userId, normalized));
    for (const row of rows) {
      await this.recordChange({
        operatorUserId,
        targetUserId: normalized,
        scope: row.scope as PermissionScope,
        productId: row.productId,
        oldLevel: row.accessLevel as PermissionAccessLevel,
        newLevel: null,
        action: 'remove_user',
      });
    }
    return { affected: rows.length };
  }

  async listChanges(limit: number): Promise<{ items: GeoPermissionChange[] }> {
    const rows = await this.db
      .select()
      .from(geoPermissionChanges)
      .orderBy(desc(geoPermissionChanges.createdAt))
      .limit(limit);
    return {
      items: rows.map((row) => ({
        id: row.id,
        operatorUserId: row.operatorUserId,
        targetUserId: row.targetUserId,
        scope: row.scope as PermissionScope,
        productId: row.productId,
        oldLevel: (row.oldLevel ?? null) as PermissionAccessLevel | null,
        newLevel: (row.newLevel ?? null) as PermissionAccessLevel | null,
        action: row.action as GeoPermissionChangeAction,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /**
   * 幂等迁移：旧 viewers/editers 两组名单 → 两级权限。
   * leaders → ALL_PRODUCTS/EDIT_ANALYZE；editors → PRODUCT/EDIT_ANALYZE；
   * 仅 viewers → PRODUCT/VIEW；已有授权不覆盖（重跑安全）。
   */
  async migrateFromLegacy(operatorUserId: string): Promise<GeoPermissionMigrateResult> {
    const config = await this.reportAccess.getAccessConfig();
    let inserted = 0;
    let skipped = 0;

    for (const leader of config.leaders) {
      const existing = await this.findGrant(leader, 'ALL_PRODUCTS', null);
      if (existing) {
        skipped += 1;
        continue;
      }
      await this.insertGrant(leader, 'ALL_PRODUCTS', null, 'EDIT_ANALYZE', operatorUserId);
      await this.recordChange({
        operatorUserId,
        targetUserId: leader,
        scope: 'ALL_PRODUCTS',
        productId: null,
        oldLevel: null,
        newLevel: 'EDIT_ANALYZE',
        action: 'migrate',
      });
      inserted += 1;
    }

    for (const [category, access] of Object.entries(config.products)) {
      if (!ALL_CATEGORIES.includes(category)) continue;
      const editors = [...new Set(access.editors)];
      const viewersOnly = access.viewers.filter((id: string) => !editors.includes(id));
      for (const editor of editors) {
        const existing = await this.findGrant(editor, 'PRODUCT', category);
        if (existing) {
          skipped += 1;
          continue;
        }
        await this.insertGrant(editor, 'PRODUCT', category, 'EDIT_ANALYZE', operatorUserId);
        await this.recordChange({
          operatorUserId,
          targetUserId: editor,
          scope: 'PRODUCT',
          productId: category,
          oldLevel: null,
          newLevel: 'EDIT_ANALYZE',
          action: 'migrate',
        });
        inserted += 1;
      }
      for (const viewer of viewersOnly) {
        const existing = await this.findGrant(viewer, 'PRODUCT', category);
        if (existing) {
          skipped += 1;
          continue;
        }
        await this.insertGrant(viewer, 'PRODUCT', category, 'VIEW', operatorUserId);
        await this.recordChange({
          operatorUserId,
          targetUserId: viewer,
          scope: 'PRODUCT',
          productId: category,
          oldLevel: null,
          newLevel: 'VIEW',
          action: 'migrate',
        });
        inserted += 1;
      }
    }
    return { inserted, skipped };
  }
}
