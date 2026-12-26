import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { desc, gte, sql } from 'drizzle-orm';
import {
  geoAppApiMetrics,
  geoAppVisits,
  geoMigrationLogs,
  geoOperationLogs,
} from '@server/database/schema';
import {
  GEO_OPERATION_ACTION_LABELS,
  type DevAnalyticsLatencyPoint,
  type DevAnalyticsMigration,
  type DevAnalyticsOperationStat,
  type DevAnalyticsOverview,
  type DevAnalyticsPageStat,
  type DevAnalyticsPageViewPoint,
  type DevAnalyticsRequestPoint,
  type DevAnalyticsTopUser,
  type DevAnalyticsUserPoint,
  type DevAnalyticsVisitor,
  type GeoOperationLogAction,
} from '@shared/api.interface';
import {
  LATENCY_BUCKETS,
  REQUEST_ERROR_KEY,
  REQUEST_TOTAL_KEY,
} from '@server/modules/app-analytics/app-analytics.constants';
import { AppAnalyticsService } from '@server/modules/app-analytics/app-analytics.service';
import {
  percentileFromBuckets,
  shanghaiDate,
} from '@server/modules/app-analytics/app-analytics.utils';

const DAY_MS = 24 * 60 * 60 * 1000;
export const ANALYTICS_MAX_DAYS = 90;
const MAX_VISITORS = 50;
const VISIT_ROW_LIMIT = 20000;
const USER_LOOKUP_BATCH = 50;
const MAX_PAGES = 10;

function listDates(from: string, to: string): string[] {
  const result: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor.getTime() <= end.getTime()) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setTime(cursor.getTime() + DAY_MS);
  }
  return result;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function toAction(raw: string): GeoOperationLogAction | null {
  const found = (Object.keys(GEO_OPERATION_ACTION_LABELS) as GeoOperationLogAction[]).find(
    (key: GeoOperationLogAction) => key === raw,
  );
  return found ?? null;
}

interface VisitorAgg {
  userId: string;
  firstSeen: string;
  lastSeen: string;
  days: Set<string>;
  pv: number;
  devices: Set<string>;
  pages: Set<string>;
}

interface PageAgg {
  pv: number;
  users: Set<string>;
}

@Injectable()
export class AnalyticsOverviewService {
  private readonly logger = new Logger(AnalyticsOverviewService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly authNPaasService: AuthNPaasService,
    private readonly appAnalyticsService: AppAnalyticsService,
  ) {}

  async getOverview(rawDays: number, appId: string): Promise<DevAnalyticsOverview> {
    const days = Math.min(Math.max(Math.floor(rawDays) || 30, 1), ANALYTICS_MAX_DAYS);
    // 先把内存里的接口统计落库，保证概览读到的是最新数据
    await this.appAnalyticsService.flush();
    const sinceDate = shanghaiDate(new Date(Date.now() - (days - 1) * DAY_MS));
    const sinceTime = new Date(`${sinceDate}T00:00:00+08:00`);

    const visitRows = await this.db
      .select({
        statDate: geoAppVisits.statDate,
        userId: geoAppVisits.userId,
        pagePath: geoAppVisits.pagePath,
        deviceType: geoAppVisits.deviceType,
        pv: geoAppVisits.pv,
        updatedAt: geoAppVisits.updatedAt,
      })
      .from(geoAppVisits)
      .where(gte(geoAppVisits.statDate, sinceDate))
      .limit(VISIT_ROW_LIMIT);

    const firstSeenRows = await this.db
      .select({
        userId: geoAppVisits.userId,
        firstSeen: sql<string>`min(${geoAppVisits.statDate})::text`,
      })
      .from(geoAppVisits)
      .groupBy(geoAppVisits.userId);

    const metricRows = await this.db
      .select({
        statDate: geoAppApiMetrics.statDate,
        metricKey: geoAppApiMetrics.metricKey,
        count: geoAppApiMetrics.count,
        updatedAt: geoAppApiMetrics.updatedAt,
      })
      .from(geoAppApiMetrics)
      .where(gte(geoAppApiMetrics.statDate, sinceDate));

    let updatedAt: string | null = null;
    const noteUpdated = (value: unknown): void => {
      const iso = toIso(value);
      if (iso && (!updatedAt || iso > updatedAt)) updatedAt = iso;
    };

    const allDates: string[] = [];
    const dailyUsers = new Map<string, Set<string>>();
    const dailyPv = new Map<string, { all: number; desktop: number; mobile: number }>();
    const pageMap = new Map<string, PageAgg>();
    const visitorMap = new Map<string, VisitorAgg>();

    for (const row of visitRows) {
      const date = String(row.statDate).slice(0, 10);
      const userId = String(row.userId);
      const page = String(row.pagePath);
      const device = String(row.deviceType);
      const pv = Number(row.pv) || 0;
      allDates.push(date);
      noteUpdated(row.updatedAt);

      const users = dailyUsers.get(date) ?? new Set<string>();
      users.add(userId);
      dailyUsers.set(date, users);

      const pvOfDay = dailyPv.get(date) ?? { all: 0, desktop: 0, mobile: 0 };
      pvOfDay.all += pv;
      if (device === 'mobile') pvOfDay.mobile += pv;
      else pvOfDay.desktop += pv;
      dailyPv.set(date, pvOfDay);

      const pageAgg = pageMap.get(page) ?? { pv: 0, users: new Set<string>() };
      pageAgg.pv += pv;
      pageAgg.users.add(userId);
      pageMap.set(page, pageAgg);

      let visitor = visitorMap.get(userId);
      if (!visitor) {
        visitor = {
          userId,
          firstSeen: date,
          lastSeen: date,
          days: new Set<string>(),
          pv: 0,
          devices: new Set<string>(),
          pages: new Set<string>(),
        };
        visitorMap.set(userId, visitor);
      }
      if (date < visitor.firstSeen) visitor.firstSeen = date;
      if (date > visitor.lastSeen) visitor.lastSeen = date;
      visitor.days.add(date);
      visitor.pv += pv;
      visitor.devices.add(device);
      visitor.pages.add(page);
    }

    const metricMap = new Map<string, Map<string, number>>();
    for (const row of metricRows) {
      const date = String(row.statDate).slice(0, 10);
      allDates.push(date);
      noteUpdated(row.updatedAt);
      const counts = metricMap.get(date) ?? new Map<string, number>();
      counts.set(String(row.metricKey), Number(row.count) || 0);
      metricMap.set(date, counts);
    }

    const dataStart = allDates.length ? allDates.reduce((a, b) => (a < b ? a : b)) : null;
    const dataEnd = allDates.length ? allDates.reduce((a, b) => (a > b ? a : b)) : null;
    const rangeStart = dataStart && dataStart > sinceDate ? dataStart : sinceDate;
    const dates = dataEnd ? listDates(rangeStart, dataEnd) : [];

    const firstSeenDates = firstSeenRows
      .map((row: { firstSeen: string }) => String(row.firstSeen).slice(0, 10))
      .sort();
    const newUsersByDate = new Map<string, number>();
    for (const date of firstSeenDates) {
      newUsersByDate.set(date, (newUsersByDate.get(date) ?? 0) + 1);
    }

    let cumulativePointer = 0;
    const userTrend: DevAnalyticsUserPoint[] = dates.map((date: string) => {
      while (
        cumulativePointer < firstSeenDates.length &&
        firstSeenDates[cumulativePointer] <= date
      ) {
        cumulativePointer += 1;
      }
      return {
        date,
        activeUsers: dailyUsers.get(date)?.size ?? 0,
        newUsers: newUsersByDate.get(date) ?? 0,
        totalUsers: cumulativePointer,
      };
    });

    const pageViewTrend: DevAnalyticsPageViewPoint[] = dates.map((date: string) => {
      const pvOfDay = dailyPv.get(date);
      return {
        date,
        all: pvOfDay?.all ?? 0,
        desktop: pvOfDay?.desktop ?? 0,
        mobile: pvOfDay?.mobile ?? 0,
      };
    });

    const requestTrend: DevAnalyticsRequestPoint[] = dates.map((date: string) => {
      const counts = metricMap.get(date);
      return {
        date,
        total: counts?.get(REQUEST_TOTAL_KEY) ?? 0,
        error: counts?.get(REQUEST_ERROR_KEY) ?? 0,
      };
    });

    const windowBuckets = new Map<string, number>();
    const latencyTrend: DevAnalyticsLatencyPoint[] = [];
    for (const date of dates) {
      const counts = metricMap.get(date);
      if (!counts) continue;
      const dayBuckets = new Map<string, number>();
      for (const bucket of LATENCY_BUCKETS) {
        const value = counts.get(bucket.key) ?? 0;
        if (value <= 0) continue;
        dayBuckets.set(bucket.key, value);
        windowBuckets.set(bucket.key, (windowBuckets.get(bucket.key) ?? 0) + value);
      }
      if (dayBuckets.size === 0) continue;
      latencyTrend.push({
        date,
        p50: percentileFromBuckets(dayBuckets, 0.5),
        p99: percentileFromBuckets(dayBuckets, 0.99),
      });
    }

    const sum = (list: number[]): number => list.reduce((acc: number, item: number) => acc + item, 0);
    const pageViews = sum(pageViewTrend.map((point: DevAnalyticsPageViewPoint) => point.all));
    const requests = sum(requestTrend.map((point: DevAnalyticsRequestPoint) => point.total));
    const errors = sum(requestTrend.map((point: DevAnalyticsRequestPoint) => point.error));
    const lastUserPoint = userTrend[userTrend.length - 1];

    const summary = {
      pageViews,
      desktopViews: sum(pageViewTrend.map((point: DevAnalyticsPageViewPoint) => point.desktop)),
      mobileViews: sum(pageViewTrend.map((point: DevAnalyticsPageViewPoint) => point.mobile)),
      activeUsers: lastUserPoint?.activeUsers ?? 0,
      newUsers: sum(userTrend.map((point: DevAnalyticsUserPoint) => point.newUsers)),
      totalUsers: lastUserPoint?.totalUsers ?? 0,
      requests,
      errors,
      errorRate: requests > 0 ? Math.round((errors / requests) * 1000) / 10 : 0,
      p50LatencyMs: percentileFromBuckets(windowBuckets, 0.5),
      p99LatencyMs: percentileFromBuckets(windowBuckets, 0.99),
    };

    const pageDistribution: DevAnalyticsPageStat[] = [...pageMap.entries()]
      .map(([page, agg]: [string, PageAgg]) => ({
        page,
        pv: agg.pv,
        users: agg.users.size,
      }))
      .sort((a, b) => b.pv - a.pv || a.page.localeCompare(b.page))
      .slice(0, MAX_PAGES);

    const actionRows = await this.db
      .select({
        action: geoOperationLogs.action,
        count: sql<number>`count(*)::int`,
      })
      .from(geoOperationLogs)
      .where(gte(geoOperationLogs.createdAt, sinceTime))
      .groupBy(geoOperationLogs.action)
      .orderBy(desc(sql`count(*)`));

    const byAction: DevAnalyticsOperationStat[] = [];
    for (const row of actionRows) {
      const action = toAction(String(row.action));
      if (!action) continue;
      byAction.push({
        action,
        label: GEO_OPERATION_ACTION_LABELS[action],
        count: Number(row.count) || 0,
      });
    }

    const userRows = await this.db
      .select({
        userId: geoOperationLogs.userId,
        userName: sql<string>`max(${geoOperationLogs.userName})`,
        count: sql<number>`count(*)::int`,
      })
      .from(geoOperationLogs)
      .where(gte(geoOperationLogs.createdAt, sinceTime))
      .groupBy(geoOperationLogs.userId)
      .orderBy(desc(sql`count(*)`))
      .limit(5);

    const topUsers: DevAnalyticsTopUser[] = userRows.map((row) => ({
      userId: String(row.userId),
      userName: String(row.userName ?? ''),
      count: Number(row.count) || 0,
    }));

    const migrationRows = await this.db
      .select({
        createdAt: geoMigrationLogs.createdAt,
        totalRows: geoMigrationLogs.totalRows,
        ok: geoMigrationLogs.ok,
        message: geoMigrationLogs.message,
      })
      .from(geoMigrationLogs)
      .orderBy(desc(geoMigrationLogs.createdAt))
      .limit(5);

    const migrations: DevAnalyticsMigration[] = migrationRows.map((row) => ({
      createdAt: toIso(row.createdAt),
      totalRows: Number(row.totalRows) || 0,
      ok: Boolean(row.ok),
      message: String(row.message ?? ''),
    }));

    const visitorList = [...visitorMap.values()]
      .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen) || b.pv - a.pv)
      .slice(0, MAX_VISITORS);

    const profileMap = new Map<string, { name: string; avatar: string | null }>();
    if (appId && visitorList.length) {
      try {
        for (let start = 0; start < visitorList.length; start += USER_LOOKUP_BATCH) {
          const chunk = visitorList
            .slice(start, start + USER_LOOKUP_BATCH)
            .map((visitor: VisitorAgg) => visitor.userId);
          const users = await this.authNPaasService.listUsersByIds(chunk);
          users.forEach((user, index: number) => {
            if (!user) return;
            profileMap.set(chunk[index], {
              name: user.name?.zh_cn ?? user.name?.en_us ?? '',
              avatar: user.avatar?.image?.large ?? null,
            });
          });
        }
      } catch (error) {
        this.logger.warn(`访问成员姓名补全失败，名单仍可读：${String(error)}`);
      }
    } else if (!appId) {
      this.logger.warn('请求上下文缺少 appId，跳过访问成员姓名补全');
    }

    const visitors: DevAnalyticsVisitor[] = visitorList.map((visitor: VisitorAgg) => ({
      userId: visitor.userId,
      userName: profileMap.get(visitor.userId)?.name ?? '',
      avatar: profileMap.get(visitor.userId)?.avatar ?? null,
      firstSeen: visitor.firstSeen,
      lastSeen: visitor.lastSeen,
      activeDays: visitor.days.size,
      pv: visitor.pv,
      devices: [...visitor.devices].sort(),
      pages: [...visitor.pages].sort(),
    }));

    this.logger.log(
      `报表概览 days=${days} 区间=${rangeStart}~${dataEnd ?? '-'} 访问行=${visitRows.length} 指标行=${metricRows.length}`,
    );

    return {
      days,
      updatedAt,
      dataStart,
      dataEnd,
      summary,
      userTrend,
      pageViewTrend,
      requestTrend,
      latencyTrend,
      operations: {
        total: sum(byAction.map((item: DevAnalyticsOperationStat) => item.count)),
        byAction,
        topUsers,
      },
      migrations,
      pageDistribution,
      visitors,
    };
  }
}
