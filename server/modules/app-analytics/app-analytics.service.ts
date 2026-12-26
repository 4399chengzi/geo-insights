import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import { geoAppApiMetrics, geoAppVisits } from '@server/database/schema';
import {
  FLUSH_COUNTER_LIMIT,
  FLUSH_INTERVAL_MS,
  REQUEST_ERROR_KEY,
  REQUEST_TOTAL_KEY,
} from './app-analytics.constants';
import { latencyBucketKey, shanghaiDate } from './app-analytics.utils';

export interface RecordVisitParams {
  userId: string;
  page: string;
  deviceType: 'desktop' | 'mobile';
  env: string;
}

/**
 * 应用内埋点写入：页面访问按「日/用户/页面/设备」累加，接口请求先在内存计数、
 * 间隔到点后由下一次请求（或报表概览读取）落库。落库只发生在请求上下文内，
 * 保证数据库按当前登录身份注入角色。
 */
@Injectable()
export class AppAnalyticsService {
  private readonly logger = new Logger(AppAnalyticsService.name);
  private readonly counters = new Map<string, number>();
  private lastFlushAt = Date.now();
  private flushing = false;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async recordVisit(params: RecordVisitParams): Promise<void> {
    const now = new Date();
    await this.db
      .insert(geoAppVisits)
      .values({
        statDate: shanghaiDate(now),
        userId: params.userId,
        pagePath: params.page,
        deviceType: params.deviceType,
        env: params.env,
        pv: 1,
        firstSeenAt: now,
        lastSeenAt: now,
      })
      .onConflictDoUpdate({
        target: [
          geoAppVisits.statDate,
          geoAppVisits.userId,
          geoAppVisits.pagePath,
          geoAppVisits.deviceType,
        ],
        set: {
          pv: sql`${geoAppVisits.pv} + 1`,
          lastSeenAt: now,
          env: params.env,
          updatedAt: sql`CURRENT_TIMESTAMP`,
        },
      });
  }

  recordRequest(statusCode: number, durationMs: number): void {
    const date = shanghaiDate(new Date());
    this.bump(date, REQUEST_TOTAL_KEY);
    if (statusCode >= 500) this.bump(date, REQUEST_ERROR_KEY);
    this.bump(date, latencyBucketKey(durationMs));
    const due =
      this.counters.size >= FLUSH_COUNTER_LIMIT ||
      Date.now() - this.lastFlushAt >= FLUSH_INTERVAL_MS;
    if (due) void this.flush();
  }

  async flush(): Promise<void> {
    if (this.flushing) return;
    if (this.counters.size === 0) {
      this.lastFlushAt = Date.now();
      return;
    }
    this.flushing = true;
    const entries = [...this.counters.entries()];
    this.counters.clear();
    this.lastFlushAt = Date.now();
    try {
      const values = entries.map(([key, count]: [string, number]) => {
        const [statDate, metricKey] = key.split('|');
        return { statDate, metricKey, count };
      });
      await this.db
        .insert(geoAppApiMetrics)
        .values(values)
        .onConflictDoUpdate({
          target: [geoAppApiMetrics.statDate, geoAppApiMetrics.metricKey],
          set: {
            count: sql`${geoAppApiMetrics.count} + excluded.count`,
            updatedAt: sql`CURRENT_TIMESTAMP`,
          },
        });
    } catch (error) {
      for (const [key, count] of entries) {
        this.counters.set(key, (this.counters.get(key) ?? 0) + count);
      }
      this.logger.warn(`接口统计落库失败，计数已保留待下次重试：${String(error)}`);
    } finally {
      this.flushing = false;
    }
  }

  private bump(date: string, metricKey: string): void {
    const key = `${date}|${metricKey}`;
    this.counters.set(key, (this.counters.get(key) ?? 0) + 1);
  }
}
