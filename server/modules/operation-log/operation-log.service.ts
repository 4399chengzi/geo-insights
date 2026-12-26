import { Inject, Injectable, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { desc } from 'drizzle-orm';
import { geoOperationLogs } from '@server/database/schema';
import {
  GEO_OPERATION_ACTION_LABELS,
  type GeoOperationLog,
  type GeoOperationLogAction,
} from '@shared/api.interface';

function toAction(raw: string): GeoOperationLogAction | null {
  const action: GeoOperationLogAction | undefined = (
    Object.keys(GEO_OPERATION_ACTION_LABELS) as GeoOperationLogAction[]
  ).find((key: GeoOperationLogAction) => key === raw);
  return action ?? null;
}

@Injectable()
export class OperationLogService {
  private readonly logger = new Logger(OperationLogService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async record(
    userId: string,
    userName: string,
    action: GeoOperationLogAction,
    category?: string | null,
    detail?: string | null,
  ): Promise<void> {
    if (!userId) return;
    try {
      await this.db.insert(geoOperationLogs).values({
        userId,
        userName: userName || '',
        action,
        category: category ?? null,
        detail: detail ? detail.slice(0, 1024) : null,
      });
      this.logger.log(
        `操作审计：${userName || userId} ${GEO_OPERATION_ACTION_LABELS[action]}` +
          `${category ? ` · ${category}` : ''}${detail ? ` · ${detail}` : ''}`,
      );
    } catch (error) {
      this.logger.warn(
        `操作审计写入失败 user=${userId} action=${action}：${String(error)}`,
      );
    }
  }

  async list(limit: number): Promise<GeoOperationLog[]> {
    const rows = await this.db
      .select({
        id: geoOperationLogs.id,
        userId: geoOperationLogs.userId,
        userName: geoOperationLogs.userName,
        action: geoOperationLogs.action,
        category: geoOperationLogs.category,
        detail: geoOperationLogs.detail,
        createdAt: geoOperationLogs.createdAt,
      })
      .from(geoOperationLogs)
      .orderBy(desc(geoOperationLogs.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      ...row,
      action: toAction(row.action) ?? 'save_access',
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
