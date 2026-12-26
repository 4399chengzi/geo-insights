import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, gte, inArray, isNull, like, lte, or, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
  geoBrands,
  geoCompetitorMentionGapDaily,
  geoConcerns,
  geoFirstRankCoverageDaily,
  geoMentionProductDaily,
  geoMentionRate,
  geoMentionRuns,
  geoOpportunityDaily,
  geoProductAttitudeDaily,
  geoProducts,
  geoRecommendationRateDaily,
  geoRecommendationWinRateDaily,
  geoTop3CoverageDaily,
  geoVoiceShareDaily,
  geoGeneratedReports,
} from '@server/database/schema';
import type {
  GeoCompetitorItem,
  GeoDataStatus,
  GeoGeneratedReportMeta,
  GeoOverview,
  GeoProductItem,
  GeoReportBrief,
  GeoTrendPoint,
  LatestGeoGeneratedReport,
  SaveGeoGeneratedReportRequest,
  SaveGeoGeneratedReportResponse,
} from '@shared/api.interface';

interface WindowRange {
  start: string;
  end: string;
}

const intSum = (column: unknown) => sql<number>`coalesce(sum(${column}), 0)::int`;
const dateMin = (column: unknown) =>
  sql<string | null>`to_char(min(${column}), 'YYYY-MM-DD')`;
const dateMax = (column: unknown) =>
  sql<string | null>`to_char(max(${column}), 'YYYY-MM-DD')`;

@Injectable()
export class GeoReportService {
  private readonly logger = new Logger(GeoReportService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  private loadDataWindow(): Promise<{ min: string; max: string }> {
    return this.cache.wrap(
      'geo:report:data-window',
      async () => {
        const [row] = await this.db
          .select({
            min: dateMin(geoMentionProductDaily.statDate),
            max: dateMax(geoMentionProductDaily.statDate),
          })
          .from(geoMentionProductDaily);
        return { min: row?.min ?? '', max: row?.max ?? '' };
      },
      60_000,
    );
  }

  private async resolveWindow(
    start?: string,
    end?: string,
  ): Promise<WindowRange> {
    if (start && end) return { start, end };
    const { min, max } = await this.loadDataWindow();
    return { start: start || min, end: end || max };
  }

  private async resolveProduct(productName: string): Promise<{ ids: string[]; names: string[] }> {
    let rows = await this.db
      .select({ productId: geoProducts.productId, name: geoProducts.name })
      .from(geoProducts)
      .where(and(isNull(geoProducts.delFlg), eq(geoProducts.name, productName)));
    if (!rows.length) {
      const segments = productName.split('&').map((segment) => segment.trim()).filter(Boolean);
      const brandConditions = segments.length
        ? [or(...segments.map((segment) => like(geoBrands.name, `%${segment}%`)))]
        : [eq(geoBrands.name, productName)];
      const brands = await this.db
        .select({ brandId: geoBrands.brandId })
        .from(geoBrands)
        .where(and(isNull(geoBrands.delFlg), ...brandConditions));
      const brandIds = brands.map((row) => row.brandId).filter((id): id is string => !!id);
      if (brandIds.length) {
        rows = await this.db
          .select({ productId: geoProducts.productId, name: geoProducts.name })
          .from(geoProducts)
          .where(and(isNull(geoProducts.delFlg), inArray(geoProducts.brandId, brandIds)));
      }
    }
    return {
      ids: rows.map((row) => row.productId).filter((id): id is string => !!id),
      names: rows.map((row) => row.name ?? '').filter(Boolean),
    };
  }

  private metricCondition(
    table: { productId: AnyPgColumn; statDate: AnyPgColumn },
    ids: string[],
    window: WindowRange,
  ) {
    return and(
      ids.length ? inArray(table.productId, ids) : sql`false`,
      gte(table.statDate, window.start),
      lte(table.statDate, window.end),
    )!;
  }

  async getStatus(): Promise<GeoDataStatus> {
    const [productRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(geoProducts)
      .where(isNull(geoProducts.delFlg));
    const [concernRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(geoConcerns)
      .where(isNull(geoConcerns.delFlg));
    const [windowRow] = await this.db
      .select({
        min: dateMin(geoMentionProductDaily.statDate),
        max: dateMax(geoMentionProductDaily.statDate),
      })
      .from(geoMentionProductDaily);
    const [runRow] = await this.db
      .select({
        publishedAt: geoMentionRuns.publishedAt,
        status: geoMentionRuns.status,
      })
      .from(geoMentionRuns)
      .orderBy(desc(geoMentionRuns.publishedAt))
      .limit(1);

    return {
      ok: true,
      productCount: productRow?.count ?? 0,
      concernCount: concernRow?.count ?? 0,
      windowStart: windowRow?.min ?? null,
      windowEnd: windowRow?.max ?? null,
      latestRunAt: runRow?.publishedAt ? runRow.publishedAt.toISOString() : null,
      latestRunStatus: runRow?.status ?? null,
    };
  }

  async getProducts(): Promise<GeoProductItem[]> {
    const rows = await this.db
      .select({
        name: geoProducts.name,
        activeName: geoProducts.activeName,
        description: geoProducts.description,
      })
      .from(geoProducts)
      .where(isNull(geoProducts.delFlg))
      .orderBy(asc(geoProducts.id));

    const windows = await this.cache.wrap(
      'geo:report:product-windows',
      () =>
        this.db
          .select({
            productName: geoMentionProductDaily.productName,
            min: dateMin(geoMentionProductDaily.statDate),
            max: dateMax(geoMentionProductDaily.statDate),
          })
          .from(geoMentionProductDaily)
          .groupBy(geoMentionProductDaily.productName),
      60_000,
    );
    const windowMap = new Map(
      windows.map((row) => [row.productName, row]),
    );

    return rows.map((row) => ({
      name: row.name ?? '',
      activeName: row.activeName ?? null,
      description: row.description ?? null,
      dataStart: windowMap.get(row.name ?? '')?.min ?? null,
      dataEnd: windowMap.get(row.name ?? '')?.max ?? null,
    }));
  }

  async getOverview(
    productName: string,
    start?: string,
    end?: string,
  ): Promise<GeoOverview> {
    const window = await this.resolveWindow(start, end);
    const product = await this.resolveProduct(productName);

    const productDailyWhere = this.metricCondition(geoMentionProductDaily, product.ids, window);
    const rateWhere = this.metricCondition(geoMentionRate, product.ids, window);
    const top3Where = this.metricCondition(geoTop3CoverageDaily, product.ids, window);
    const firstWhere = this.metricCondition(geoFirstRankCoverageDaily, product.ids, window);
    const recWhere = this.metricCondition(geoRecommendationRateDaily, product.ids, window);
    const winWhere = this.metricCondition(geoRecommendationWinRateDaily, product.ids, window);
    const attWhere = this.metricCondition(geoProductAttitudeDaily, product.ids, window);
    const oppWhere = this.metricCondition(geoOpportunityDaily, product.ids, window);

    const [
      voiceRows,
      rateRows,
      top3Rows,
      firstRows,
      recRows,
      winRows,
      attRows,
      oppRows,
    ] = await Promise.all([
      this.db
        .select({
          mention: intSum(geoMentionProductDaily.mentionCount),
          valid: intSum(geoMentionProductDaily.validAnswerCount),
        })
        .from(geoMentionProductDaily)
        .where(productDailyWhere),
      this.db
        .select({
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere),
      this.db
        .select({
          top3: intSum(geoTop3CoverageDaily.top3Count),
          valid: intSum(geoTop3CoverageDaily.validAnswerCount),
        })
        .from(geoTop3CoverageDaily)
        .where(top3Where),
      this.db
        .select({
          first: intSum(geoFirstRankCoverageDaily.firstCount),
          valid: intSum(geoFirstRankCoverageDaily.validAnswerCount),
        })
        .from(geoFirstRankCoverageDaily)
        .where(firstWhere),
      this.db
        .select({
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
          valid: intSum(geoRecommendationRateDaily.validAnswerCount),
        })
        .from(geoRecommendationRateDaily)
        .where(recWhere),
      this.db
        .select({
          win: intSum(geoRecommendationWinRateDaily.winCount),
          comparable: intSum(geoRecommendationWinRateDaily.comparableCount),
        })
        .from(geoRecommendationWinRateDaily)
        .where(winWhere),
      this.db
        .select({
          positive: intSum(geoProductAttitudeDaily.positiveCount),
          neutral: intSum(geoProductAttitudeDaily.neutralCount),
          negative: intSum(geoProductAttitudeDaily.negativeCount),
          mixed: intSum(geoProductAttitudeDaily.mixedCount),
          evaluable: intSum(geoProductAttitudeDaily.evaluableCount),
        })
        .from(geoProductAttitudeDaily)
        .where(attWhere),
      this.db
        .select({
          opportunity: intSum(geoOpportunityDaily.opportunityCount),
          valid: intSum(geoOpportunityDaily.validAnswerCount),
        })
        .from(geoOpportunityDaily)
        .where(oppWhere),
    ]);

    const platformRows = await this.db
      .select({
        platform: geoMentionProductDaily.platform,
        mention: intSum(geoMentionProductDaily.mentionCount),
        valid: intSum(geoMentionProductDaily.validAnswerCount),
      })
      .from(geoMentionProductDaily)
      .where(productDailyWhere)
      .groupBy(geoMentionProductDaily.platform)
      .orderBy(desc(intSum(geoMentionProductDaily.validAnswerCount)));

    return {
      productName,
      matchedProductNames: product.names,
      window,
      voice: { numerator: voiceRows[0]?.mention ?? 0, denominator: voiceRows[0]?.valid ?? 0 },
      mentionRate: { numerator: rateRows[0]?.mention ?? 0, denominator: rateRows[0]?.valid ?? 0 },
      top3Coverage: { numerator: top3Rows[0]?.top3 ?? 0, denominator: top3Rows[0]?.valid ?? 0 },
      firstRankCoverage: { numerator: firstRows[0]?.first ?? 0, denominator: firstRows[0]?.valid ?? 0 },
      recommendation: { numerator: recRows[0]?.recommended ?? 0, denominator: recRows[0]?.valid ?? 0 },
      winRate: { numerator: winRows[0]?.win ?? 0, denominator: winRows[0]?.comparable ?? 0 },
      attitude: {
        positive: attRows[0]?.positive ?? 0,
        neutral: attRows[0]?.neutral ?? 0,
        negative: attRows[0]?.negative ?? 0,
        mixed: attRows[0]?.mixed ?? 0,
        evaluable: attRows[0]?.evaluable ?? 0,
      },
      opportunity: { numerator: oppRows[0]?.opportunity ?? 0, denominator: oppRows[0]?.valid ?? 0 },
      platforms: platformRows.map((row) => ({
        platform: row.platform ?? '',
        mentionCount: row.mention,
        validAnswerCount: row.valid,
      })),
    };
  }

  async getTrend(
    productName: string,
    start?: string,
    end?: string,
  ): Promise<GeoTrendPoint[]> {
    const window = await this.resolveWindow(start, end);
    const product = await this.resolveProduct(productName);
    const [mentionRows, top3Rows, recRows] = await Promise.all([
      this.db
        .select({
          statDate: geoMentionProductDaily.statDate,
          mention: intSum(geoMentionProductDaily.mentionCount),
          valid: intSum(geoMentionProductDaily.validAnswerCount),
        })
        .from(geoMentionProductDaily)
        .where(this.metricCondition(geoMentionProductDaily, product.ids, window))
        .groupBy(geoMentionProductDaily.statDate)
        .orderBy(asc(geoMentionProductDaily.statDate)),
      this.db
        .select({
          statDate: geoTop3CoverageDaily.statDate,
          top3: intSum(geoTop3CoverageDaily.top3Count),
        })
        .from(geoTop3CoverageDaily)
        .where(this.metricCondition(geoTop3CoverageDaily, product.ids, window))
        .groupBy(geoTop3CoverageDaily.statDate)
        .orderBy(asc(geoTop3CoverageDaily.statDate)),
      this.db
        .select({
          statDate: geoRecommendationRateDaily.statDate,
          rec: intSum(geoRecommendationRateDaily.recommendedCount),
        })
        .from(geoRecommendationRateDaily)
        .where(
          this.metricCondition(geoRecommendationRateDaily, product.ids, window),
        )
        .groupBy(geoRecommendationRateDaily.statDate)
        .orderBy(asc(geoRecommendationRateDaily.statDate)),
    ]);
    const top3Map = new Map(
      top3Rows.map((row) => [row.statDate, row.top3]),
    );
    const recMap = new Map(recRows.map((row) => [row.statDate, row.rec]));
    return mentionRows.map((row) => ({
      statDate: row.statDate ?? '',
      mentionCount: row.mention,
      validAnswerCount: row.valid,
      top3Count: top3Map.get(row.statDate) ?? 0,
      recommendCount: recMap.get(row.statDate) ?? 0,
    }));
  }

  async getCompetitors(
    productName: string,
    start?: string,
    end?: string,
  ): Promise<GeoCompetitorItem[]> {
    const window = await this.resolveWindow(start, end);
    const product = await this.resolveProduct(productName);
    const ownIdSet = new Set(product.ids);
    const gapRows = product.ids.length
      ? await this.db
          .select({
            productId: geoCompetitorMentionGapDaily.productId,
            productName: sql<string | null>`max(${geoCompetitorMentionGapDaily.productName})`,
          })
          .from(geoCompetitorMentionGapDaily)
          .where(
            and(
              inArray(geoCompetitorMentionGapDaily.primaryProductId, product.ids),
              gte(geoCompetitorMentionGapDaily.statDate, window.start),
              lte(geoCompetitorMentionGapDaily.statDate, window.end),
            ),
          )
          .groupBy(geoCompetitorMentionGapDaily.productId)
      : [];
    const nameById = new Map<string, string>();
    const competitorIds: string[] = [];
    for (const row of gapRows) {
      const productId = row.productId ?? '';
      if (!productId || ownIdSet.has(productId)) continue;
      competitorIds.push(productId);
      if (row.productName) nameById.set(productId, row.productName);
    }
    if (!competitorIds.length) {
      this.logger.log(
        `competitors for ${productName}: 0 rows (no group peers), window ${window.start}~${window.end}`,
      );
      return [];
    }
    const rows = await this.db
      .select({
        productId: geoVoiceShareDaily.productId,
        mention: intSum(geoVoiceShareDaily.mentionCount),
        valid: intSum(geoVoiceShareDaily.validAnswerCount),
      })
      .from(geoVoiceShareDaily)
      .where(
        and(
          inArray(geoVoiceShareDaily.productId, competitorIds),
          gte(geoVoiceShareDaily.statDate, window.start),
          lte(geoVoiceShareDaily.statDate, window.end),
        ),
      )
      .groupBy(geoVoiceShareDaily.productId)
      .orderBy(desc(intSum(geoVoiceShareDaily.mentionCount)));
    this.logger.log(
      `competitors for ${productName}: ${rows.length} rows, window ${window.start}~${window.end}`,
    );
    return rows.map((row) => ({
      productName: nameById.get(row.productId ?? '') ?? '',
      mentionCount: row.mention,
      validAnswerCount: row.valid,
    }));
  }

  async getBrief(
    productName: string,
    start?: string,
    end?: string,
  ): Promise<GeoReportBrief> {
    const [overview, trend, competitors] = await Promise.all([
      this.getOverview(productName, start, end),
      this.getTrend(productName, start, end),
      this.getCompetitors(productName, start, end),
    ]);
    return {
      productName,
      matchedProductNames: overview.matchedProductNames,
      window: overview.window,
      overview,
      trend,
      competitors,
    };
  }

  async saveGenerated(
    dto: SaveGeoGeneratedReportRequest,
  ): Promise<SaveGeoGeneratedReportResponse> {
    const window = await this.resolveWindow(dto.windowStart, dto.windowEnd);
    const [row] = await this.db
      .insert(geoGeneratedReports)
      .values({
        productName: dto.productName,
        windowStart: window.start,
        windowEnd: window.end,
        html: dto.html,
        model: dto.model,
      })
      .returning({ id: geoGeneratedReports.id });
    if (!row) throw new InternalServerErrorException('报告保存失败');
    return { id: row.id };
  }

  async getLatestGenerated(productName: string): Promise<LatestGeoGeneratedReport | null> {
    const rows = await this.db
      .select({
        id: geoGeneratedReports.id,
        productName: geoGeneratedReports.productName,
        windowStart: geoGeneratedReports.windowStart,
        windowEnd: geoGeneratedReports.windowEnd,
        createdAt: geoGeneratedReports.createdAt,
        html: geoGeneratedReports.html,
      })
      .from(geoGeneratedReports)
      .where(eq(geoGeneratedReports.productName, productName))
      .orderBy(desc(geoGeneratedReports.createdAt))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    const meta: GeoGeneratedReportMeta = {
      id: row.id,
      productName: row.productName,
      windowStart: String(row.windowStart),
      windowEnd: String(row.windowEnd),
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    };
    return { meta, html: row.html };
  }
}
