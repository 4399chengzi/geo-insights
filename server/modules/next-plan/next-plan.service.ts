import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { geoNextPlans } from '@server/database/schema';
import type { GeoNextPlan } from '@shared/api.interface';

export function shanghaiMonthNow(): string {
  const shifted = Date.now() + 8 * 3600_000;
  return new Date(shifted).toISOString().slice(0, 7);
}

export function shiftMonth(month: string, offset: number): string {
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  if (!year || !mon || month.length !== 7) return month;
  const total = year * 12 + (mon - 1) + offset;
  const targetYear = Math.floor(total / 12);
  const targetMonth = ((total % 12) + 12) % 12 + 1;
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}`;
}

@Injectable()
export class NextPlanService {
  private readonly logger = new Logger(NextPlanService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async getCurrentPlan(category: string): Promise<GeoNextPlan> {
    const planMonth = shanghaiMonthNow();
    const rows = await this.db
      .select({
        category: geoNextPlans.category,
        planMonth: geoNextPlans.planMonth,
        content: geoNextPlans.content,
        updatedAt: geoNextPlans.updatedAt,
      })
      .from(geoNextPlans)
      .where(
        and(
          eq(geoNextPlans.category, category),
          eq(geoNextPlans.planMonth, planMonth),
        ),
      )
      .limit(1);
    const row = rows[0];
    return {
      category,
      planMonth,
      content: row?.content ?? null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  }

  async savePlan(
    userId: string,
    category: string,
    content: string,
  ): Promise<GeoNextPlan> {
    const planMonth = shanghaiMonthNow();
    const [saved] = await this.db
      .insert(geoNextPlans)
      .values({ category, planMonth, content })
      .onConflictDoUpdate({
        target: [geoNextPlans.category, geoNextPlans.planMonth],
        set: { content, updatedAt: new Date() },
      })
      .returning({
        category: geoNextPlans.category,
        planMonth: geoNextPlans.planMonth,
        content: geoNextPlans.content,
        updatedAt: geoNextPlans.updatedAt,
      });
    this.logger.log(
      `next plan saved: category=${category}, month=${planMonth}, user=${userId}, ${content.length} chars`,
    );
    return {
      category: saved.category,
      planMonth: saved.planMonth,
      content: saved.content,
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  /** 分析窗口 month=M 时读取 M-1 的计划，供 AI 结合分析；无计划返回 null */
  async getLastMonthPlan(
    category: string,
    month: string,
  ): Promise<string | null> {
    const lastMonth = shiftMonth(month, -1);
    const rows = await this.db
      .select({ content: geoNextPlans.content })
      .from(geoNextPlans)
      .where(
        and(
          eq(geoNextPlans.category, category),
          eq(geoNextPlans.planMonth, lastMonth),
        ),
      )
      .limit(1);
    const content = rows[0]?.content?.trim();
    return content ? content : null;
  }
}
