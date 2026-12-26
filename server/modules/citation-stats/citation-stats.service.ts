import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, exists, inArray, sql } from 'drizzle-orm';
import {
  geoAnswerCitations,
  geoMentionRunProduct,
  geoMentionRuns,
  geoTasks,
} from '@server/database/schema';
import type {
  GeoCitationPageDetail,
  GeoCitationStatsResponse,
  GeoSourceDistributionItem,
} from '@shared/api.interface';
import {
  aggregateCitationDomains,
  citationDomainOf,
  normalizeCitationUrl,
  platformLabelOf,
  siteLabelOf,
  type CitationPageAgg,
  type CitationRawRow,
} from './citation-url';

const TOP_SOURCE_LIMIT = 10;
const PAGE_DETAIL_LIMIT = 5;
const ROUND_TO_1 = (value: number): number => Math.round(value * 10) / 10;

@Injectable()
export class CitationStatsService {
  private readonly logger = new Logger(CitationStatsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  /**
   * 按业务组 + 时间窗统计引用来源分布：
   * 有效运行（出现在 run_product 中）→ 最新有效尝试 → 引用 URL 规范化去重 → 按域名汇总
   */
  async compute(
    category: string,
    start: string,
    end: string,
    platform?: string,
  ): Promise<GeoCitationStatsResponse> {
    const runRows = await this.db
      .select({ runId: geoMentionRuns.runId })
      .from(geoMentionRuns)
      .innerJoin(geoTasks, eq(geoTasks.taskId, geoMentionRuns.taskId))
      .where(
        and(
          sql`regexp_replace(coalesce(${geoTasks.sourcePlanName}, ''), '\s', '', 'g') = regexp_replace(${category}, '\s', '', 'g')`,
          sql`coalesce(${geoMentionRuns.availableAt}, ${geoMentionRuns.runCreatedAt}) >= ${`${start} 00:00:00+08`}::timestamptz`,
          sql`coalesce(${geoMentionRuns.availableAt}, ${geoMentionRuns.runCreatedAt}) < ${`${end} 00:00:00+08`}::timestamptz + interval '1 day'`,
          exists(
            this.db
              .select({ one: sql`1` })
              .from(geoMentionRunProduct)
              .where(eq(geoMentionRunProduct.runId, geoMentionRuns.runId)),
          ),
        ),
      );

    const runIds = runRows
      .map((row) => row.runId)
      .filter((id): id is string => typeof id === 'string' && id !== '');
    if (!runIds.length) {
      return { category, window: { start, end }, citationTotal: 0, items: [] };
    }

    const platformFilter = platform && platform !== 'all' ? platform : null;
    const citationConditions = [inArray(geoAnswerCitations.runId, runIds)];
    if (platformFilter) {
      citationConditions.push(eq(geoAnswerCitations.platform, platformFilter));
    }

    const citationRows = await this.db
      .select({
        attemptId: geoAnswerCitations.attemptId,
        platform: geoAnswerCitations.platform,
        url: geoAnswerCitations.url,
        title: geoAnswerCitations.title,
      })
      .from(geoAnswerCitations)
      .where(and(...citationConditions));

    const { total, domainPages } = aggregateCitationDomains(
      citationRows.map((row): CitationRawRow => ({
        attemptId: row.attemptId,
        platform: row.platform,
        url: row.url,
        title: row.title,
      })),
    );

    const sortedDomains = [...domainPages.entries()]
      .map(([domain, pages]) => ({
        domain,
        count: [...pages.values()].reduce(
          (sum: number, page: CitationPageAgg) => sum + page.count,
          0,
        ),
        pages,
      }))
        .sort(
          (a, b) => b.count - a.count || a.domain.localeCompare(b.domain),
        );

    const items: GeoSourceDistributionItem[] = [];
    if (total > 0) {
      for (const entry of sortedDomains.slice(0, TOP_SOURCE_LIMIT)) {
        const details: GeoCitationPageDetail[] = [...entry.pages.entries()]
          .map(([url, page]) => ({
            url,
            title: page.title,
            platforms: [...page.platforms].map(platformLabelOf),
            count: page.count,
          }))
          .sort(
            (a, b) => b.count - a.count || a.url.localeCompare(b.url),
          )
          .slice(0, PAGE_DETAIL_LIMIT);
        items.push({
          domain: entry.domain,
          label: siteLabelOf(entry.domain),
          count: entry.count,
          share: ROUND_TO_1((entry.count * 100) / total),
          details,
        });
      }
      const restEntries = sortedDomains.slice(TOP_SOURCE_LIMIT);
      if (restEntries.length) {
        const restCount = restEntries.reduce(
          (sum: number, entry: { count: number }) => sum + entry.count,
          0,
        );
        items.push({
          domain: '__others__',
          label: '其他来源',
          count: restCount,
          share: ROUND_TO_1((restCount * 100) / total),
          isOther: true,
        });
      }
    }

    this.logger.log(
      `citation stats computed: ${category} ${start}~${end}, runs ${runIds.length}, pairs ${total}, domains ${sortedDomains.length}`,
    );
    return { category, window: { start, end }, citationTotal: total, items };
  }
}
