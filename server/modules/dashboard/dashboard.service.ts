import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, gt, gte, inArray, isNull, like, lte, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
  geoAnswerCitations,
  geoAnswerTexts,
  geoBrands,
  geoCollectionValidityDaily,
  geoCompetitorMentionGapDaily,
  geoConditionalRankDaily,
  geoConcerns,
  geoFirstRankCoverageDaily,
  geoJourneyMentionRateDaily,
  geoMentionProductDaily,
  geoMentionRate,
  geoMentionRunConcern,
  geoMentionRunPlatforms,
  geoMentionRunProduct,
  geoOpportunityDaily,
  geoPlatformCoverageDaily,
  geoProductAttitudeDaily,
  geoProducts,
  geoRecommendationRateDaily,
  geoRecommendationWinRateDaily,
  geoTop3CoverageDaily,
  geoVoiceShareDaily,
} from '@server/database/schema';
import {
  GEO_REPORT_CATEGORIES,
  type DashboardAnswerDetail,
  type DashboardAttitudeInsights,
  type DashboardAttitudePlatformNegative,
  type DashboardAttitudeSummary,
  type DashboardCollectionResponse,
  type DashboardCollectionRow,
  type DashboardCoverageItem,
  type DashboardCoverageMetric,
  type DashboardGapRow,
  type DashboardGroupProduct,
  type DashboardGroupSummaryResponse,
  type DashboardGroupTrendsResponse,
  type DashboardHomeProduct,
  type DashboardHomeResponse,
  type DashboardJourneyRow,
  type DashboardMentionPoint,
  type DashboardMetaResponse,
  type DashboardNegativeAnswer,
  type DashboardNegativeQuestion,
  type DashboardNegativeSource,
  type DashboardOpportunityRow,
  type DashboardPlatformMatrixCell,
  type DashboardPlatformPoint,
  type DashboardPlatformStatus,
  type DashboardProductMetric,
  type DashboardRankMetric,
  type DashboardRankPoint,
  type DashboardRatioMetric,
  type DashboardRatioPoint,
  type DashboardRecommendMetric,
  type DashboardRecommendProductItem,
  type DashboardShareItem,
  type DashboardWinMetric,
  type DashboardWindow,
} from '@shared/api.interface';
import { citationDomainOf } from '@server/modules/citation-stats/citation-url';
import { siteLabelOf } from '@shared/site-labels';

const normalizeGroupName = (value: string): string =>
  value.replace(/\s+/g, '').replace(/＆/g, '&');

interface WindowRange {
  start: string;
  end: string;
}

interface GroupTable {
  productId: AnyPgColumn;
  statDate: AnyPgColumn;
  platform: AnyPgColumn;
}

interface CoverageAccumulator {
  promptId: string;
  promptText: string;
  mention: number;
  valid: number;
}

interface PlatformAccumulator {
  valid: number;
  mentioned: number;
}

const JOURNEYS: string[] = ['认知', '比较', '决策', '使用'];
const PROMPT_LIMIT = 50;
const FALLBACK_START = '1970-01-01';
const FALLBACK_END = '2999-12-31';

const intSum = (column: unknown) => sql<number>`coalesce(sum(${column}), 0)::int`;
const dateMin = (column: unknown) =>
  sql<string | null>`to_char(min(${column}), 'YYYY-MM-DD')`;
const dateMax = (column: unknown) =>
  sql<string | null>`to_char(max(${column}), 'YYYY-MM-DD')`;
const maxText = (column: unknown) => sql<string | null>`max(${column})`;

@Injectable()
export class DashboardService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  private loadDataWindow(): Promise<{ min: string; max: string }> {
    return this.cache.wrap(
      'geo:dashboard:data-window',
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

  private platformValue(platform?: string): string | null {
    return platform && platform !== 'all' ? platform : null;
  }

  private async resolveWindow(start?: string, end?: string): Promise<DashboardWindow> {
    const { min: dataMin, max: dataMax } = await this.loadDataWindow();
    let from = start || dataMin;
    let to = end || dataMax;
    if (start && dataMin && start < dataMin) from = dataMin;
    if (end && dataMax && end > dataMax) to = dataMax;
    if (from && to && from > to) {
      throw new BadRequestException('开始日期不能晚于结束日期');
    }
    return { start: from || FALLBACK_START, end: to || FALLBACK_END };
  }

  private loadAllPlatforms(): Promise<string[]> {
    return this.cache.wrap(
      'geo:dashboard:platforms',
      async () => {
        const rows = await this.db
          .select({ platform: geoMentionRunPlatforms.platform })
          .from(geoMentionRunPlatforms)
          .groupBy(geoMentionRunPlatforms.platform)
          .orderBy(asc(geoMentionRunPlatforms.platform));
        const platforms: string[] = [];
        for (const row of rows) {
          if (row.platform) platforms.push(row.platform);
        }
        return platforms;
      },
      60_000,
    );
  }

  private async resolveProducts(category: string): Promise<DashboardGroupProduct[]> {
    let rows: { productId: string | null; name: string | null }[] = await this.db
      .select({ productId: geoProducts.productId, name: geoProducts.name })
      .from(geoProducts)
      .where(and(isNull(geoProducts.delFlg), eq(geoProducts.name, category)));
    if (!rows.length) {
      const segments = category
        .split('&')
        .map((segment) => segment.trim())
        .filter(Boolean);
      const brandConditions = segments.length
        ? [or(...segments.map((segment) => like(geoBrands.name, `%${segment}%`)))]
        : [eq(geoBrands.name, category)];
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
    const products: DashboardGroupProduct[] = [];
    for (const row of rows) {
      if (!row.productId) continue;
      products.push({ productId: row.productId, productName: row.name ?? '' });
    }
    return products;
  }

  private groupWindowCondition(
    table: GroupTable,
    ids: string[],
    window: WindowRange,
    platform?: string,
  ): SQL {
    const conditions: SQL[] = [
      inArray(table.productId, ids),
      gte(table.statDate, window.start),
      lte(table.statDate, window.end),
    ];
    const platformFilter = this.platformValue(platform);
    if (platformFilter) conditions.push(eq(table.platform, platformFilter));
    return and(...conditions)!;
  }

  private gapCondition(ids: string[], window: WindowRange, platform?: string): SQL {
    const conditions: SQL[] = [
      inArray(geoCompetitorMentionGapDaily.primaryProductId, ids),
      gte(geoCompetitorMentionGapDaily.statDate, window.start),
      lte(geoCompetitorMentionGapDaily.statDate, window.end),
    ];
    const platformFilter = this.platformValue(platform);
    if (platformFilter) {
      conditions.push(eq(geoCompetitorMentionGapDaily.platform, platformFilter));
    }
    return and(...conditions)!;
  }

  private visibleCategories(visibleCategories: readonly string[]): string[] {
    return GEO_REPORT_CATEGORIES.filter((category) => visibleCategories.includes(category));
  }

  private async resolveGroupProducts(
    visibleCategories: readonly string[],
  ): Promise<{ category: string; products: DashboardGroupProduct[] }[]> {
    return Promise.all(
      this.visibleCategories(visibleCategories).map(async (category: string) => ({
        category,
        products: await this.resolveProducts(category),
      })),
    );
  }

  async getMeta(visibleCategories: string[]): Promise<DashboardMetaResponse> {
    const [window, platforms, groups] = await Promise.all([
      this.resolveWindow(),
      this.loadAllPlatforms(),
      this.resolveGroupProducts(visibleCategories),
    ]);
    return { window, platforms, groups };
  }

  async getHome(
    start?: string,
    end?: string,
    platform?: string,
  ): Promise<DashboardHomeResponse> {
    const [window, grouped, allPlatforms] = await Promise.all([
      this.resolveWindow(start, end),
      this.resolveGroupProducts(GEO_REPORT_CATEGORIES),
      this.loadAllPlatforms(),
    ]);
    const emptyResponse: DashboardHomeResponse = {
      window,
      products: [],
      allPlatforms,
      platformMatrix: [],
    };
    if (!grouped.length) return emptyResponse;

    const products: DashboardHomeProduct[] = [];
    const seen = new Set<string>();
    for (const group of grouped) {
      for (const product of group.products) {
        if (seen.has(product.productId)) continue;
        seen.add(product.productId);
        products.push({
          productId: product.productId,
          productName: product.productName,
          category: group.category,
          hasSample: false,
          mentionCount: 0,
          validCount: 0,
          recommendedCount: 0,
          trend: [],
        });
      }
    }
    if (!products.length) return { window, products, allPlatforms, platformMatrix: [] };

    const ids = products.map((product) => product.productId);
    const rateWhere = this.groupWindowCondition(geoMentionRate, ids, window, platform);
    const recommendWhere = this.groupWindowCondition(
      geoRecommendationRateDaily,
      ids,
      window,
      platform,
    );

    const [mentionRows, recommendRows, trendRows, matrixMentionRows, matrixRecommendRows] =
      await Promise.all([
      this.db
        .select({
          productId: geoMentionRate.productId,
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.productId),
      this.db
        .select({
          productId: geoRecommendationRateDaily.productId,
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
        })
        .from(geoRecommendationRateDaily)
        .where(recommendWhere)
        .groupBy(geoRecommendationRateDaily.productId),
      this.db
        .select({
          productId: geoMentionRate.productId,
          statDate: geoMentionRate.statDate,
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.productId, geoMentionRate.statDate)
        .orderBy(asc(geoMentionRate.statDate)),
      this.db
        .select({
          productId: geoMentionRate.productId,
          platform: geoMentionRate.platform,
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.productId, geoMentionRate.platform),
      this.db
        .select({
          productId: geoRecommendationRateDaily.productId,
          platform: geoRecommendationRateDaily.platform,
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
          valid: intSum(geoRecommendationRateDaily.validAnswerCount),
        })
        .from(geoRecommendationRateDaily)
        .where(recommendWhere)
        .groupBy(geoRecommendationRateDaily.productId, geoRecommendationRateDaily.platform),
      ]);

    const byId = new Map(products.map((product) => [product.productId, product]));
    for (const row of mentionRows) {
      const product = row.productId ? byId.get(row.productId) : undefined;
      if (!product) continue;
      product.mentionCount = row.mention;
      product.validCount = row.valid;
      product.hasSample = row.valid > 0;
    }
    for (const row of recommendRows) {
      const product = row.productId ? byId.get(row.productId) : undefined;
      if (!product) continue;
      product.recommendedCount = row.recommended;
    }
    const trendById = new Map<string, DashboardMentionPoint[]>();
    for (const row of trendRows) {
      if (!row.productId || !row.statDate) continue;
      const points = trendById.get(row.productId) ?? [];
      points.push({ date: row.statDate, mentionCount: row.mention, validCount: row.valid });
      trendById.set(row.productId, points);
    }
    for (const product of products) {
      product.trend = trendById.get(product.productId) ?? [];
    }

    const matrixMap = new Map<string, DashboardPlatformMatrixCell>();
    for (const row of matrixMentionRows) {
      if (!row.productId || !row.platform) continue;
      matrixMap.set(`${row.productId}|${row.platform}`, {
        productId: row.productId,
        platform: row.platform,
        mentionCount: row.mention,
        validCount: row.valid,
        recommendedCount: 0,
        recommendedValidCount: 0,
      });
    }
    for (const row of matrixRecommendRows) {
      if (!row.productId || !row.platform) continue;
      const cell = matrixMap.get(`${row.productId}|${row.platform}`) ?? {
        productId: row.productId,
        platform: row.platform,
        mentionCount: 0,
        validCount: 0,
        recommendedCount: 0,
        recommendedValidCount: 0,
      };
      cell.recommendedCount = row.recommended;
      cell.recommendedValidCount = row.valid;
      matrixMap.set(`${row.productId}|${row.platform}`, cell);
    }

    return {
      window,
      products,
      allPlatforms,
      platformMatrix: [...matrixMap.values()],
    };
  }

  async getGroupSummary(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
    productId?: string,
  ): Promise<DashboardGroupSummaryResponse> {
    const [window, products, allPlatforms] = await Promise.all([
      this.resolveWindow(start, end),
      this.resolveProducts(category),
      this.loadAllPlatforms(),
    ]);

    const ids = products.map((product) => product.productId);
    const emptyResponse: DashboardGroupSummaryResponse = {
      window,
      products,
      allPlatforms,
      mention: {},
      coverage: {},
      platforms: {},
      recommend: {},
      recommendAll: [],
      avgRank: {},
      top3: {},
      firstRank: {},
      winRate: {},
      attitude: {},
      attitudeInsights: {
        platformNegative: [],
        topNegativeQuestions: [],
        negativeAnswers: [],
        negativeSources: [],
      },
      journey: [],
      gap: [],
      share: [],
      opportunity: [],
    };
    if (!ids.length) return emptyResponse;

    const idSet = new Set(ids);
    const focusIds =
      productId && idSet.has(productId) ? [productId] : ids;
    const focusSet = new Set(focusIds);
    const rateWhere = this.groupWindowCondition(geoMentionRate, ids, window, platform);

    const [
      mentionRows,
      coverageRows,
      platformRows,
      recommendRows,
      rankRows,
      top3Rows,
      firstRows,
      winRows,
      attitudeRows,
      attitudePlatformRows,
      attitudeQuestionRows,
      journeyRows,
      journeyPromptRows,
      promptTextRows,
      runConcernRows,
      gapTotalsRows,
      opportunityRows,
    ] = await Promise.all([
      this.db
        .select({
          productId: geoMentionRate.productId,
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.productId),
      this.db
        .select({
          productId: geoMentionRate.productId,
          promptId: geoMentionRate.promptId,
          promptText: geoMentionRate.promptText,
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.productId, geoMentionRate.promptId, geoMentionRate.promptText),
      this.db
        .select({
          productId: geoPlatformCoverageDaily.productId,
          platform: geoPlatformCoverageDaily.platform,
          valid: intSum(geoPlatformCoverageDaily.validRunCount),
          mentioned: intSum(geoPlatformCoverageDaily.mentionedRunCount),
        })
        .from(geoPlatformCoverageDaily)
        .where(this.groupWindowCondition(geoPlatformCoverageDaily, ids, window, platform))
        .groupBy(geoPlatformCoverageDaily.productId, geoPlatformCoverageDaily.platform),
      this.db
        .select({
          productId: geoRecommendationRateDaily.productId,
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
          valid: intSum(geoRecommendationRateDaily.validAnswerCount),
        })
        .from(geoRecommendationRateDaily)
        .where(this.groupWindowCondition(geoRecommendationRateDaily, ids, window, platform))
        .groupBy(geoRecommendationRateDaily.productId),
      this.db
        .select({
          productId: geoConditionalRankDaily.productId,
          rankSum: intSum(geoConditionalRankDaily.rankSum),
          ranked: intSum(geoConditionalRankDaily.rankedAnswerCount),
        })
        .from(geoConditionalRankDaily)
        .where(this.groupWindowCondition(geoConditionalRankDaily, ids, window, platform))
        .groupBy(geoConditionalRankDaily.productId),
      this.db
        .select({
          productId: geoTop3CoverageDaily.productId,
          numerator: intSum(geoTop3CoverageDaily.top3Count),
          denominator: intSum(geoTop3CoverageDaily.validAnswerCount),
        })
        .from(geoTop3CoverageDaily)
        .where(this.groupWindowCondition(geoTop3CoverageDaily, ids, window, platform))
        .groupBy(geoTop3CoverageDaily.productId),
      this.db
        .select({
          productId: geoFirstRankCoverageDaily.productId,
          numerator: intSum(geoFirstRankCoverageDaily.firstCount),
          denominator: intSum(geoFirstRankCoverageDaily.validAnswerCount),
        })
        .from(geoFirstRankCoverageDaily)
        .where(this.groupWindowCondition(geoFirstRankCoverageDaily, ids, window, platform))
        .groupBy(geoFirstRankCoverageDaily.productId),
      this.db
        .select({
          productId: geoRecommendationWinRateDaily.productId,
          numerator: intSum(geoRecommendationWinRateDaily.winCount),
          denominator: intSum(geoRecommendationWinRateDaily.comparableCount),
        })
        .from(geoRecommendationWinRateDaily)
        .where(this.groupWindowCondition(geoRecommendationWinRateDaily, ids, window, platform))
        .groupBy(geoRecommendationWinRateDaily.productId),
      this.db
        .select({
          productId: geoProductAttitudeDaily.productId,
          positive: intSum(geoProductAttitudeDaily.positiveCount),
          neutral: intSum(geoProductAttitudeDaily.neutralCount),
          negative: intSum(geoProductAttitudeDaily.negativeCount),
          mixed: intSum(geoProductAttitudeDaily.mixedCount),
          evaluable: intSum(geoProductAttitudeDaily.evaluableCount),
          review: intSum(geoProductAttitudeDaily.reviewCount),
        })
        .from(geoProductAttitudeDaily)
        .where(this.groupWindowCondition(geoProductAttitudeDaily, ids, window, platform))
        .groupBy(geoProductAttitudeDaily.productId),
      this.db
        .select({
          productId: geoProductAttitudeDaily.productId,
          platform: geoProductAttitudeDaily.platform,
          negative: intSum(geoProductAttitudeDaily.negativeCount),
          evaluable: intSum(geoProductAttitudeDaily.evaluableCount),
        })
        .from(geoProductAttitudeDaily)
        .where(this.groupWindowCondition(geoProductAttitudeDaily, ids, window, platform))
        .groupBy(geoProductAttitudeDaily.productId, geoProductAttitudeDaily.platform),
      this.db
        .select({
          productId: geoProductAttitudeDaily.productId,
          promptId: geoProductAttitudeDaily.promptId,
          concernName: maxText(geoProductAttitudeDaily.concernName),
          negative: intSum(geoProductAttitudeDaily.negativeCount),
          evaluable: intSum(geoProductAttitudeDaily.evaluableCount),
        })
        .from(geoProductAttitudeDaily)
        .where(this.groupWindowCondition(geoProductAttitudeDaily, ids, window, platform))
        .groupBy(geoProductAttitudeDaily.productId, geoProductAttitudeDaily.promptId),
      this.db
        .select({
          journey: geoJourneyMentionRateDaily.journey,
          productId: geoJourneyMentionRateDaily.productId,
          mention: intSum(geoJourneyMentionRateDaily.mentionCount),
          valid: intSum(geoJourneyMentionRateDaily.validAnswerCount),
        })
        .from(geoJourneyMentionRateDaily)
        .where(this.groupWindowCondition(geoJourneyMentionRateDaily, ids, window, platform))
        .groupBy(geoJourneyMentionRateDaily.journey, geoJourneyMentionRateDaily.productId),
      this.db
        .select({
          journey: geoJourneyMentionRateDaily.journey,
          promptId: geoJourneyMentionRateDaily.promptId,
        })
        .from(geoJourneyMentionRateDaily)
        .where(this.groupWindowCondition(geoJourneyMentionRateDaily, ids, window, platform))
        .groupBy(geoJourneyMentionRateDaily.journey, geoJourneyMentionRateDaily.promptId)
        .orderBy(
          asc(geoJourneyMentionRateDaily.journey),
          asc(geoJourneyMentionRateDaily.promptId),
        ),
      this.db
        .select({
          promptId: geoMentionRate.promptId,
          promptText: geoMentionRate.promptText,
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.promptId, geoMentionRate.promptText),
      this.db
        .select({
          promptId: geoMentionRunConcern.promptId,
          promptText: geoMentionRunConcern.promptText,
        })
        .from(geoMentionRunConcern)
        .where(inArray(geoMentionRunConcern.productId, ids))
        .groupBy(geoMentionRunConcern.promptId, geoMentionRunConcern.promptText),
      this.db
        .select({
          productId: geoCompetitorMentionGapDaily.productId,
          productName: maxText(geoCompetitorMentionGapDaily.productName),
          mention: intSum(geoCompetitorMentionGapDaily.mentionCount),
          valid: intSum(geoCompetitorMentionGapDaily.validAnswerCount),
        })
        .from(geoCompetitorMentionGapDaily)
        .where(this.gapCondition(focusIds, window, platform))
        .groupBy(geoCompetitorMentionGapDaily.productId),
      this.db
        .select({
          promptId: geoOpportunityDaily.promptId,
          opportunityCount: intSum(geoOpportunityDaily.opportunityCount),
          valid: intSum(geoOpportunityDaily.validAnswerCount),
          platforms: sql<string[]>`coalesce(
            (array_agg(distinct ${geoOpportunityDaily.platform})
              filter (where ${geoOpportunityDaily.platform} is not null))::text[],
            '{}'::text[]
          )`,
          lastDate: dateMax(geoOpportunityDaily.statDate),
        })
        .from(geoOpportunityDaily)
        .where(this.groupWindowCondition(geoOpportunityDaily, focusIds, window, platform))
        .groupBy(geoOpportunityDaily.promptId),
    ]);

    const mention: Record<string, DashboardProductMetric> = {};
    for (const id of ids) mention[id] = { mentionCount: 0, validCount: 0 };
    for (const row of mentionRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      mention[row.productId] = { mentionCount: row.mention, validCount: row.valid };
    }

    const coverageAccumulators = new Map<string, CoverageAccumulator>();
    for (const row of coverageRows) {
      if (!row.productId || !row.promptId || !idSet.has(row.productId)) continue;
      const key = `${row.productId}|${row.promptId}`;
      const current = coverageAccumulators.get(key);
      if (current) {
        current.mention += row.mention;
        current.valid += row.valid;
        if (!current.promptText && row.promptText) current.promptText = row.promptText;
      } else {
        coverageAccumulators.set(key, {
          promptId: row.promptId,
          promptText: row.promptText ?? '',
          mention: row.mention,
          valid: row.valid,
        });
      }
    }
    const coverageItems = new Map<string, DashboardCoverageItem[]>();
    for (const [key, accumulator] of coverageAccumulators) {
      if (accumulator.valid <= 0) continue;
      const productId = key.slice(0, key.indexOf('|'));
      const items = coverageItems.get(productId) ?? [];
      items.push({
        promptId: accumulator.promptId,
        promptText: accumulator.promptText,
        covered: accumulator.mention > 0,
        mentionCount: accumulator.mention,
        validCount: accumulator.valid,
      });
      coverageItems.set(productId, items);
    }
    const coverage: Record<string, DashboardCoverageMetric> = {};
    for (const id of ids) {
      const items = coverageItems.get(id) ?? [];
      items.sort((left, right) => {
        if (left.covered !== right.covered) return left.covered ? -1 : 1;
        return right.mentionCount - left.mentionCount;
      });
      coverage[id] = {
        coveredCount: items.filter((item) => item.covered).length,
        totalCount: items.length,
        items,
      };
    }

    const platformTotals = new Map<string, Map<string, PlatformAccumulator>>();
    for (const row of platformRows) {
      if (!row.productId || !row.platform || !idSet.has(row.productId)) continue;
      const byPlatform =
        platformTotals.get(row.productId) ?? new Map<string, PlatformAccumulator>();
      const current = byPlatform.get(row.platform) ?? { valid: 0, mentioned: 0 };
      current.valid += row.valid;
      current.mentioned += row.mentioned;
      byPlatform.set(row.platform, current);
      platformTotals.set(row.productId, byPlatform);
    }
    const platforms: Record<string, DashboardPlatformStatus[]> = {};
    for (const id of ids) {
      const byPlatform = platformTotals.get(id) ?? new Map<string, PlatformAccumulator>();
      const names = [...allPlatforms];
      for (const platformName of byPlatform.keys()) {
        if (!names.includes(platformName)) names.push(platformName);
      }
      platforms[id] = names.map((platformName) => {
        const current = byPlatform.get(platformName);
        return {
          platform: platformName,
          sampled: (current?.valid ?? 0) > 0,
          mentioned: (current?.mentioned ?? 0) > 0,
          mentionCount: current?.mentioned ?? 0,
          validCount: current?.valid ?? 0,
        };
      });
    }

    const recommend: Record<string, DashboardRecommendMetric> = {};
    for (const id of ids) recommend[id] = { recommendedCount: 0, validCount: 0 };
    for (const row of recommendRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      recommend[row.productId] = { recommendedCount: row.recommended, validCount: row.valid };
    }

    const avgRank: Record<string, DashboardRankMetric> = {};
    for (const id of ids) avgRank[id] = { rankSum: 0, rankedCount: 0 };
    for (const row of rankRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      avgRank[row.productId] = { rankSum: row.rankSum, rankedCount: row.ranked };
    }

    const top3: Record<string, DashboardRatioMetric> = {};
    for (const id of ids) top3[id] = { numerator: 0, denominator: 0 };
    for (const row of top3Rows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      top3[row.productId] = { numerator: row.numerator, denominator: row.denominator };
    }

    const firstRank: Record<string, DashboardRatioMetric> = {};
    for (const id of ids) firstRank[id] = { numerator: 0, denominator: 0 };
    for (const row of firstRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      firstRank[row.productId] = { numerator: row.numerator, denominator: row.denominator };
    }

    const winRate: Record<string, DashboardWinMetric> = {};
    for (const id of ids) winRate[id] = { winCount: 0, comparableCount: 0 };
    for (const row of winRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      winRate[row.productId] = {
        winCount: row.numerator,
        comparableCount: row.denominator,
      };
    }

    const attitude: Record<string, DashboardAttitudeSummary> = {};
    for (const id of ids) {
      attitude[id] = {
        positive: 0,
        neutral: 0,
        negative: 0,
        mixed: 0,
        evaluable: 0,
        reviewCount: 0,
      };
    }
    for (const row of attitudeRows) {
      if (!row.productId || !idSet.has(row.productId)) continue;
      attitude[row.productId] = {
        positive: row.positive,
        neutral: row.neutral,
        negative: row.negative,
        mixed: row.mixed,
        evaluable: row.evaluable,
        reviewCount: row.review,
      };
    }

    const promptTextMap = new Map<string, string>();
    for (const row of promptTextRows) {
      if (!row.promptId || !row.promptText) continue;
      if (!promptTextMap.has(row.promptId)) promptTextMap.set(row.promptId, row.promptText);
    }
    for (const row of runConcernRows) {
      if (!row.promptId || !row.promptText) continue;
      if (!promptTextMap.has(row.promptId)) promptTextMap.set(row.promptId, row.promptText);
    }

    const platformNegative: DashboardAttitudePlatformNegative[] = attitudePlatformRows
      .filter((row) => {
        const productId = row.productId ?? '';
        return productId !== '' && idSet.has(productId) && row.negative > 0;
      })
      .map((row) => ({
        productId: row.productId ?? '',
        platform: row.platform ?? '',
        negative: row.negative,
        evaluable: row.evaluable,
      }));

    const negativeQuestionCandidates: DashboardNegativeQuestion[] = attitudeQuestionRows
      .filter((row) => {
        const productId = row.productId ?? '';
        return (
          productId !== '' &&
          idSet.has(productId) &&
          (row.promptId ?? '') !== '' &&
          row.negative > 0
        );
      })
      .map((row) => {
        const promptId = row.promptId ?? '';
        return {
          productId: row.productId ?? '',
          promptId,
          question: promptTextMap.get(promptId) ?? row.concernName ?? '',
          concernName: row.concernName ?? '',
          negative: row.negative,
          evaluable: row.evaluable,
        };
      });
    negativeQuestionCandidates.sort((left, right) => right.negative - left.negative);
    const topNegativeQuestions = negativeQuestionCandidates.slice(0, 12);

    let negativeAnswers: DashboardNegativeAnswer[] = [];
    let negativeSources: DashboardNegativeSource[] = [];
    const topPromptIds = [...new Set(topNegativeQuestions.map((item) => item.promptId))];
    if (topPromptIds.length) {
      const windowStart = new Date(`${window.start}T00:00:00+08:00`);
      const windowEnd = new Date(`${window.end}T23:59:59.999+08:00`);
      const answerRows = await this.db
        .select({
          promptId: geoAnswerTexts.promptId,
          attemptId: geoAnswerTexts.attemptId,
          platform: geoAnswerTexts.platform,
          question: geoAnswerTexts.question,
          answer: geoAnswerTexts.answer,
          citedAt: geoAnswerTexts.citedAt,
        })
        .from(geoAnswerTexts)
        .where(
          and(
            inArray(geoAnswerTexts.promptId, topPromptIds),
            gte(geoAnswerTexts.citedAt, windowStart),
            lte(geoAnswerTexts.citedAt, windowEnd),
          ),
        )
        .orderBy(desc(geoAnswerTexts.citedAt))
        .limit(200);
      const productOfPrompt = new Map<string, string>();
      for (const item of topNegativeQuestions) {
        if (!productOfPrompt.has(item.promptId)) {
          productOfPrompt.set(item.promptId, item.productId);
        }
      }
      const perPromptCount = new Map<string, number>();
      const picked: Array<{
        productId: string;
        promptId: string;
        attemptId: string;
        platform: string;
        question: string;
        answer: string;
        citedAt: string;
      }> = [];
      for (const row of answerRows) {
        const promptId = row.promptId ?? '';
        const answer = (row.answer ?? '').trim();
        if (!promptId || !answer) continue;
        const used = perPromptCount.get(promptId) ?? 0;
        if (used >= 2) continue;
        perPromptCount.set(promptId, used + 1);
        picked.push({
          productId: productOfPrompt.get(promptId) ?? '',
          promptId,
          attemptId: row.attemptId ?? '',
          platform: row.platform ?? '',
          question: (row.question ?? '').trim(),
          answer: answer.slice(0, 180),
          citedAt: row.citedAt ? new Date(row.citedAt).toISOString() : '',
        });
      }
      negativeAnswers = picked.map((item) => ({
        attemptId: item.attemptId,
        productId: item.productId,
        promptId: item.promptId,
        platform: item.platform,
        question: item.question,
        answer: item.answer,
        citedAt: item.citedAt,
      }));
      const attemptProduct = new Map<string, string>();
      for (const item of picked) {
        if (item.attemptId) attemptProduct.set(item.attemptId, item.productId);
      }
      const attemptIds = [...attemptProduct.keys()];
      if (attemptIds.length) {
        const citationRows = await this.db
          .select({
            attemptId: geoAnswerCitations.attemptId,
            url: geoAnswerCitations.url,
          })
          .from(geoAnswerCitations)
          .where(inArray(geoAnswerCitations.attemptId, attemptIds))
          .limit(2000);
        const domainAcc = new Map<string, DashboardNegativeSource>();
        for (const row of citationRows) {
          const domain = citationDomainOf(row.url ?? '');
          if (!domain) continue;
          const productId = attemptProduct.get(row.attemptId ?? '') ?? '';
          const key = `${productId}|${domain}`;
          const current = domainAcc.get(key);
          if (current) current.count += 1;
          else {
            domainAcc.set(key, {
              productId,
              domain,
              name: siteLabelOf(domain),
              count: 1,
            });
          }
        }
        negativeSources = [...domainAcc.values()]
          .sort((left, right) => right.count - left.count)
          .slice(0, 16);
      }
    }
    const attitudeInsights: DashboardAttitudeInsights = {
      platformNegative,
      topNegativeQuestions,
      negativeAnswers,
      negativeSources,
    };

    const journeyPromptMap = new Map<string, string[]>();
    for (const row of journeyPromptRows) {
      if (!row.journey || !row.promptId) continue;
      const promptText = promptTextMap.get(row.promptId);
      if (!promptText) continue;
      const texts = journeyPromptMap.get(row.journey) ?? [];
      if (texts.length >= PROMPT_LIMIT) continue;
      if (texts.includes(promptText)) continue;
      texts.push(promptText);
      journeyPromptMap.set(row.journey, texts);
    }

    const journeyMetrics = new Map<string, { mention: number; valid: number }>();
    for (const row of journeyRows) {
      if (!row.journey || !row.productId || !idSet.has(row.productId)) continue;
      journeyMetrics.set(`${row.journey}|${row.productId}`, {
        mention: row.mention,
        valid: row.valid,
      });
    }
    const journey: DashboardJourneyRow[] = [];
    for (const product of products) {
      for (const journeyName of JOURNEYS) {
        const metric = journeyMetrics.get(`${journeyName}|${product.productId}`);
        journey.push({
          journey: journeyName,
          productId: product.productId,
          productName: product.productName,
          mentionCount: metric?.mention ?? 0,
          validCount: metric?.valid ?? 0,
          prompts: journeyPromptMap.get(journeyName) ?? [],
        });
      }
    }

    const competitors: {
      productId: string;
      productName: string;
      mention: number;
      valid: number;
    }[] = [];
    for (const row of gapTotalsRows) {
      if (!row.productId || idSet.has(row.productId)) continue;
      competitors.push({
        productId: row.productId,
        productName: row.productName ?? '',
        mention: row.mention,
        valid: row.valid,
      });
    }
    competitors.sort((left, right) => right.mention - left.mention);

    const competitorIds = competitors.map((competitor) => competitor.productId);
    const competitorNameMap = new Map<string, string>();
    if (competitorIds.length) {
      const nameRows = await this.db
        .select({ productId: geoProducts.productId, name: geoProducts.name })
        .from(geoProducts)
        .where(inArray(geoProducts.productId, competitorIds));
      for (const row of nameRows) {
        if (row.productId && row.name) competitorNameMap.set(row.productId, row.name);
      }
    }
    const competitorNames = new Map<string, string>();
    for (const competitor of competitors) {
      const name = competitorNameMap.get(competitor.productId) || competitor.productName;
      if (name) competitorNames.set(competitor.productId, name);
    }

    const opportunityPromptIds = opportunityRows
      .map((row) => row.promptId)
      .filter((id): id is string => !!id);

    const shareIds = [...ids, ...competitorIds];
    const [shareRows, opportunityCompetitorRows, recommendAllRows] = await Promise.all([
      this.db
        .select({
          productId: geoVoiceShareDaily.productId,
          productName: maxText(geoVoiceShareDaily.productName),
          mention: intSum(geoVoiceShareDaily.mentionCount),
        })
        .from(geoVoiceShareDaily)
        .where(this.groupWindowCondition(geoVoiceShareDaily, shareIds, window, platform))
        .groupBy(geoVoiceShareDaily.productId),
      opportunityPromptIds.length
        ? this.db
            .select({
              promptId: geoCompetitorMentionGapDaily.promptId,
              productId: geoCompetitorMentionGapDaily.productId,
              productName: maxText(geoCompetitorMentionGapDaily.productName),
            })
            .from(geoCompetitorMentionGapDaily)
            .where(
              and(
                this.gapCondition(focusIds, window, platform),
                inArray(geoCompetitorMentionGapDaily.promptId, opportunityPromptIds),
                gt(geoCompetitorMentionGapDaily.mentionCount, 0),
              ),
            )
            .groupBy(
              geoCompetitorMentionGapDaily.promptId,
              geoCompetitorMentionGapDaily.productId,
            )
        : Promise.resolve(
            [] as {
              promptId: string | null;
              productId: string | null;
              productName: string | null;
            }[],
          ),
      this.db
        .select({
          productId: geoRecommendationRateDaily.productId,
          productName: maxText(geoRecommendationRateDaily.productName),
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
          valid: intSum(geoRecommendationRateDaily.validAnswerCount),
        })
        .from(geoRecommendationRateDaily)
        .where(this.groupWindowCondition(geoRecommendationRateDaily, shareIds, window, platform))
        .groupBy(geoRecommendationRateDaily.productId),
    ]);

    const ownMentionCount = focusIds.reduce(
      (total, id) => total + (mention[id]?.mentionCount ?? 0),
      0,
    );
    const ownValidCount = focusIds.reduce(
      (total, id) => total + (mention[id]?.validCount ?? 0),
      0,
    );
    const gap: DashboardGapRow[] = competitors.map((competitor) => ({
      competitorId: competitor.productId,
      competitorName: competitorNames.get(competitor.productId) ?? competitor.productId,
      ownMentionCount,
      ownValidCount,
      competitorMentionCount: competitor.mention,
      competitorValidCount: competitor.valid,
    }));

    const shareProductNames = new Map<string, string>();
    for (const product of products) {
      shareProductNames.set(product.productId, product.productName);
    }
    const share: DashboardShareItem[] = [];
    for (const row of shareRows) {
      if (!row.productId) continue;
      const isOwn = focusSet.has(row.productId);
      if (!isOwn && !competitorIds.includes(row.productId)) continue;
      const name = isOwn
        ? shareProductNames.get(row.productId) ?? row.productName ?? ''
        : competitorNames.get(row.productId) ?? row.productName ?? '';
      share.push({
        productId: row.productId,
        productName: name,
        own: isOwn,
        mentionCount: row.mention,
      });
    }
    share.sort((left, right) => right.mentionCount - left.mentionCount);

    const recommendAll: DashboardRecommendProductItem[] = [];
    for (const row of recommendAllRows) {
      if (!row.productId) continue;
      if (row.valid <= 0 && row.recommended <= 0) continue;
      const own = idSet.has(row.productId);
      const name = own
        ? shareProductNames.get(row.productId) ?? row.productName ?? ''
        : competitorNames.get(row.productId) ?? row.productName ?? '';
      recommendAll.push({
        productId: row.productId,
        productName: name,
        own,
        recommendedCount: row.recommended,
        validCount: row.valid,
      });
    }
    recommendAll.sort((left, right) => {
      const leftRate = left.validCount > 0 ? left.recommendedCount / left.validCount : -1;
      const rightRate = right.validCount > 0 ? right.recommendedCount / right.validCount : -1;
      return rightRate - leftRate;
    });

    const opportunityCompetitorMap = new Map<string, string[]>();
    for (const row of opportunityCompetitorRows) {
      if (!row.promptId || !row.productId || focusSet.has(row.productId)) continue;
      const names = opportunityCompetitorMap.get(row.promptId) ?? [];
      const name = competitorNames.get(row.productId) || row.productName || row.productId;
      if (!names.includes(name)) names.push(name);
      opportunityCompetitorMap.set(row.promptId, names);
    }

    const opportunity: { row: DashboardOpportunityRow; count: number }[] = [];
    for (const row of opportunityRows) {
      if (!row.promptId) continue;
      opportunity.push({
        row: {
          promptId: row.promptId,
          promptText: promptTextMap.get(row.promptId) ?? '',
          platforms: row.platforms ?? [],
          validAnswerCount: row.valid,
          competitorNames: opportunityCompetitorMap.get(row.promptId) ?? [],
          lastDate: row.lastDate ?? '',
          pending: row.valid === 0,
        },
        count: row.opportunityCount,
      });
    }
    opportunity.sort((left, right) => right.count - left.count);

    return {
      ...emptyResponse,
      mention,
      coverage,
      platforms,
      recommend,
      recommendAll,
      avgRank,
      top3,
      firstRank,
      winRate,
      attitude,
      attitudeInsights,
      journey,
      gap,
      share,
      opportunity: opportunity.map((entry) => entry.row),
    };
  }

  /** 负面回答详情：返回原始回答全文，并校验该回答确属当前业务组 */
  async getAnswerDetail(
    category: string,
    attemptId: string,
  ): Promise<DashboardAnswerDetail> {
    const products = await this.resolveProducts(category);
    const productIds = products
      .map((product) => product.productId)
      .filter((id): id is string => !!id);
    if (!productIds.length) {
      throw new NotFoundException('该回答不存在或已不在当前监测范围');
    }
    const rows = await this.db
      .select({
        runId: geoAnswerTexts.runId,
        platform: geoAnswerTexts.platform,
        question: geoAnswerTexts.question,
        answer: geoAnswerTexts.answer,
        citedAt: geoAnswerTexts.citedAt,
      })
      .from(geoAnswerTexts)
      .where(eq(geoAnswerTexts.attemptId, attemptId))
      .limit(1);
    const row = rows[0];
    const answer = (row?.answer ?? '').trim();
    if (!row || !row.runId || !answer) {
      throw new NotFoundException('该回答不存在或已不在当前监测范围');
    }
    const runLinks = await this.db
      .select({ productId: geoMentionRunProduct.productId })
      .from(geoMentionRunProduct)
      .where(
        and(
          eq(geoMentionRunProduct.runId, row.runId),
          inArray(geoMentionRunProduct.productId, productIds),
        ),
      )
      .limit(1);
    if (!runLinks.length) {
      throw new NotFoundException('该回答不存在或已不在当前监测范围');
    }
    const productId = runLinks[0].productId ?? '';
    const productName =
      products.find((product) => product.productId === productId)?.productName ?? '';
    const citationRows = await this.db
      .select({ url: geoAnswerCitations.url, title: geoAnswerCitations.title })
      .from(geoAnswerCitations)
      .where(eq(geoAnswerCitations.attemptId, attemptId))
      .limit(100);
    const citations = citationRows
      .map((citation) => {
        const url = (citation.url ?? '').trim();
        const domain = citationDomainOf(url);
        if (!url || !domain) return null;
        return {
          url,
          title: (citation.title ?? '').trim(),
          domain,
          name: siteLabelOf(domain),
        };
      })
      .filter((citation): citation is NonNullable<typeof citation> => citation !== null);
    return {
      attemptId,
      productId,
      productName,
      platform: row.platform ?? '',
      question: (row.question ?? '').trim(),
      answer,
      citedAt: row.citedAt ? new Date(row.citedAt).toISOString() : '',
      citations,
    };
  }

  async getGroupTrends(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
  ): Promise<DashboardGroupTrendsResponse> {
    const [window, products, allPlatforms] = await Promise.all([
      this.resolveWindow(start, end),
      this.resolveProducts(category),
      this.loadAllPlatforms(),
    ]);
    const ids = products.map((product) => product.productId);

    const mentionTrend: Record<string, DashboardMentionPoint[]> = {};
    const mentionTrendByPlatform: Record<
      string,
      Record<string, DashboardMentionPoint[]>
    > = {};
    const platformTrend: Record<string, DashboardPlatformPoint[]> = {};
    const rankTrend: Record<string, DashboardRankPoint[]> = {};
    const top3Trend: Record<string, DashboardRatioPoint[]> = {};
    const firstRankTrend: Record<string, DashboardRatioPoint[]> = {};
    const winTrend: Record<string, DashboardRatioPoint[]> = {};
    for (const id of ids) {
      mentionTrend[id] = [];
      mentionTrendByPlatform[id] = {};
      platformTrend[id] = [];
      rankTrend[id] = [];
      top3Trend[id] = [];
      firstRankTrend[id] = [];
      winTrend[id] = [];
    }
    if (!ids.length) {
      return {
        window,
        products,
        mentionTrend,
        mentionTrendByPlatform,
        competitorTrend: {},
        competitorNames: {},
        recommendTrend: {},
        platformTrend,
        rankTrend,
        top3Trend,
        firstRankTrend,
        winTrend,
      };
    }

    const idSet = new Set(ids);
    const platformTotal = allPlatforms.length;

    const [
      mentionRows,
      platformMentionRows,
      platformRows,
      rankRows,
      top3Rows,
      firstRows,
      winRows,
      competitorRows,
    ] = await Promise.all([
        this.db
          .select({
            productId: geoMentionRate.productId,
            statDate: geoMentionRate.statDate,
            mention: intSum(geoMentionRate.mentionCount),
            valid: intSum(geoMentionRate.validAnswerCount),
          })
          .from(geoMentionRate)
          .where(this.groupWindowCondition(geoMentionRate, ids, window, platform))
          .groupBy(geoMentionRate.productId, geoMentionRate.statDate)
          .orderBy(asc(geoMentionRate.statDate)),
        this.db
          .select({
            productId: geoMentionRate.productId,
            platform: geoMentionRate.platform,
            statDate: geoMentionRate.statDate,
            mention: intSum(geoMentionRate.mentionCount),
            valid: intSum(geoMentionRate.validAnswerCount),
          })
          .from(geoMentionRate)
          .where(this.groupWindowCondition(geoMentionRate, ids, window, platform))
          .groupBy(geoMentionRate.productId, geoMentionRate.platform, geoMentionRate.statDate)
          .orderBy(asc(geoMentionRate.statDate)),
        this.db
          .select({
            productId: geoPlatformCoverageDaily.productId,
            statDate: geoPlatformCoverageDaily.statDate,
            sampled: sql<number>`cast(
              count(distinct ${geoPlatformCoverageDaily.platform})
              filter (where ${geoPlatformCoverageDaily.validRunCount} > 0)
              as int
            )`,
            mentioned: sql<number>`cast(
              count(distinct ${geoPlatformCoverageDaily.platform})
              filter (where ${geoPlatformCoverageDaily.mentionedRunCount} > 0)
              as int
            )`,
          })
          .from(geoPlatformCoverageDaily)
          .where(this.groupWindowCondition(geoPlatformCoverageDaily, ids, window, platform))
          .groupBy(geoPlatformCoverageDaily.productId, geoPlatformCoverageDaily.statDate)
          .orderBy(asc(geoPlatformCoverageDaily.statDate)),
        this.db
          .select({
            productId: geoConditionalRankDaily.productId,
            statDate: geoConditionalRankDaily.statDate,
            rankSum: intSum(geoConditionalRankDaily.rankSum),
            ranked: intSum(geoConditionalRankDaily.rankedAnswerCount),
          })
          .from(geoConditionalRankDaily)
          .where(this.groupWindowCondition(geoConditionalRankDaily, ids, window, platform))
          .groupBy(geoConditionalRankDaily.productId, geoConditionalRankDaily.statDate)
          .orderBy(asc(geoConditionalRankDaily.statDate)),
        this.db
          .select({
            productId: geoTop3CoverageDaily.productId,
            statDate: geoTop3CoverageDaily.statDate,
            numerator: intSum(geoTop3CoverageDaily.top3Count),
            denominator: intSum(geoTop3CoverageDaily.validAnswerCount),
          })
          .from(geoTop3CoverageDaily)
          .where(this.groupWindowCondition(geoTop3CoverageDaily, ids, window, platform))
          .groupBy(geoTop3CoverageDaily.productId, geoTop3CoverageDaily.statDate)
          .orderBy(asc(geoTop3CoverageDaily.statDate)),
        this.db
          .select({
            productId: geoFirstRankCoverageDaily.productId,
            statDate: geoFirstRankCoverageDaily.statDate,
            numerator: intSum(geoFirstRankCoverageDaily.firstCount),
            denominator: intSum(geoFirstRankCoverageDaily.validAnswerCount),
          })
          .from(geoFirstRankCoverageDaily)
          .where(this.groupWindowCondition(geoFirstRankCoverageDaily, ids, window, platform))
          .groupBy(geoFirstRankCoverageDaily.productId, geoFirstRankCoverageDaily.statDate)
          .orderBy(asc(geoFirstRankCoverageDaily.statDate)),
        this.db
          .select({
            productId: geoRecommendationWinRateDaily.productId,
            statDate: geoRecommendationWinRateDaily.statDate,
            numerator: intSum(geoRecommendationWinRateDaily.winCount),
            denominator: intSum(geoRecommendationWinRateDaily.comparableCount),
          })
          .from(geoRecommendationWinRateDaily)
          .where(
            this.groupWindowCondition(geoRecommendationWinRateDaily, ids, window, platform),
          )
          .groupBy(
            geoRecommendationWinRateDaily.productId,
            geoRecommendationWinRateDaily.statDate,
          )
          .orderBy(asc(geoRecommendationWinRateDaily.statDate)),
        this.db
          .select({
            productId: geoCompetitorMentionGapDaily.productId,
            productName: maxText(geoCompetitorMentionGapDaily.productName),
            statDate: geoCompetitorMentionGapDaily.statDate,
            mention: intSum(geoCompetitorMentionGapDaily.mentionCount),
            valid: intSum(geoCompetitorMentionGapDaily.validAnswerCount),
          })
          .from(geoCompetitorMentionGapDaily)
          .where(this.gapCondition(ids, window, platform))
          .groupBy(
            geoCompetitorMentionGapDaily.productId,
            geoCompetitorMentionGapDaily.statDate,
          )
          .orderBy(asc(geoCompetitorMentionGapDaily.statDate)),
      ]);

    const pushPoint = <T extends { date: string }>(
      bucket: Record<string, T[]>,
      productId: string | null,
      point: T,
    ): void => {
      if (!productId || !idSet.has(productId)) return;
      const points = bucket[productId] ?? [];
      points.push(point);
      bucket[productId] = points;
    };

    for (const row of mentionRows) {
      if (!row.statDate) continue;
      pushPoint(mentionTrend, row.productId, {
        date: row.statDate,
        mentionCount: row.mention,
        validCount: row.valid,
      });
    }
    for (const row of platformMentionRows) {
      if (!row.statDate || !row.platform || !row.productId || !idSet.has(row.productId)) {
        continue;
      }
      const platformMap = mentionTrendByPlatform[row.productId] ?? {};
      const points = platformMap[row.platform] ?? [];
      points.push({ date: row.statDate, mentionCount: row.mention, validCount: row.valid });
      platformMap[row.platform] = points;
      mentionTrendByPlatform[row.productId] = platformMap;
    }
    for (const row of platformRows) {
      if (!row.statDate) continue;
      pushPoint(platformTrend, row.productId, {
        date: row.statDate,
        platformTotal,
        platformSampled: row.sampled,
        platformMentioned: row.mentioned,
      });
    }
    for (const row of rankRows) {
      if (!row.statDate) continue;
      pushPoint(rankTrend, row.productId, {
        date: row.statDate,
        rankSum: row.rankSum,
        rankedCount: row.ranked,
      });
    }
    for (const row of top3Rows) {
      if (!row.statDate) continue;
      pushPoint(top3Trend, row.productId, {
        date: row.statDate,
        numerator: row.numerator,
        denominator: row.denominator,
      });
    }
    for (const row of firstRows) {
      if (!row.statDate) continue;
      pushPoint(firstRankTrend, row.productId, {
        date: row.statDate,
        numerator: row.numerator,
        denominator: row.denominator,
      });
    }
    for (const row of winRows) {
      if (!row.statDate) continue;
      pushPoint(winTrend, row.productId, {
        date: row.statDate,
        numerator: row.numerator,
        denominator: row.denominator,
      });
    }

    const competitorTrend: Record<string, DashboardMentionPoint[]> = {};
    const competitorNames: Record<string, string> = {};
    for (const row of competitorRows) {
      if (!row.statDate || !row.productId || idSet.has(row.productId)) continue;
      const name = row.productName ?? '';
      if (name && !competitorNames[row.productId]) {
        competitorNames[row.productId] = name;
      }
      const points = competitorTrend[row.productId] ?? [];
      points.push({ date: row.statDate, mentionCount: row.mention, validCount: row.valid });
      competitorTrend[row.productId] = points;
    }

    const recommendProductIds = [...ids, ...Object.keys(competitorTrend)];
    const recommendTrend: Record<string, DashboardRatioPoint[]> = {};
    const recommendRows = await this.db
      .select({
        productId: geoRecommendationRateDaily.productId,
        statDate: geoRecommendationRateDaily.statDate,
        recommended: intSum(geoRecommendationRateDaily.recommendedCount),
        valid: intSum(geoRecommendationRateDaily.validAnswerCount),
      })
      .from(geoRecommendationRateDaily)
      .where(
        this.groupWindowCondition(
          geoRecommendationRateDaily,
          recommendProductIds,
          window,
          platform,
        ),
      )
      .groupBy(
        geoRecommendationRateDaily.productId,
        geoRecommendationRateDaily.statDate,
      )
      .orderBy(asc(geoRecommendationRateDaily.statDate));
    for (const row of recommendRows) {
      if (!row.statDate || !row.productId) continue;
      const points = recommendTrend[row.productId] ?? [];
      points.push({
        date: row.statDate,
        numerator: row.recommended,
        denominator: row.valid,
      });
      recommendTrend[row.productId] = points;
    }

    return {
      window,
      products,
      mentionTrend,
      mentionTrendByPlatform,
      competitorTrend,
      competitorNames,
      recommendTrend,
      platformTrend,
      rankTrend,
      top3Trend,
      firstRankTrend,
      winTrend,
    };
  }

  async getGroupCollection(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
  ): Promise<DashboardCollectionResponse> {
    const window = await this.resolveWindow(start, end);
    const concernRows = await this.db
      .select({ concernId: geoConcerns.concernId, name: geoConcerns.name })
      .from(geoConcerns)
      .where(like(geoConcerns.name, '%有效采集率'));
    const categoryKey = normalizeGroupName(category);
    const matchedIds = concernRows
      .filter(
        (row) =>
          !!row.concernId &&
          !!row.name &&
          normalizeGroupName(row.name) === `${categoryKey}有效采集率`,
      )
      .map((row) => row.concernId as string);
    if (!matchedIds.length) return { window, platforms: [], rows: [] };

    const conditions: SQL[] = [
      inArray(geoCollectionValidityDaily.concernId, matchedIds),
      gte(geoCollectionValidityDaily.statDate, window.start),
      lte(geoCollectionValidityDaily.statDate, window.end),
    ];
    const platformFilter = this.platformValue(platform);
    if (platformFilter) {
      conditions.push(eq(geoCollectionValidityDaily.platform, platformFilter));
    }

    const rows = await this.db
      .select({
        statDate: geoCollectionValidityDaily.statDate,
        platform: geoCollectionValidityDaily.platform,
        planned: intSum(geoCollectionValidityDaily.opportunityCount),
        valid: intSum(geoCollectionValidityDaily.completeCount),
      })
      .from(geoCollectionValidityDaily)
      .where(and(...conditions))
      .groupBy(geoCollectionValidityDaily.statDate, geoCollectionValidityDaily.platform)
      .orderBy(
        asc(geoCollectionValidityDaily.statDate),
        asc(geoCollectionValidityDaily.platform),
      );

    const platforms: string[] = [];
    const collectionRows: DashboardCollectionRow[] = [];
    for (const row of rows) {
      if (!row.statDate || !row.platform) continue;
      if (!platforms.includes(row.platform)) platforms.push(row.platform);
      collectionRows.push({
        date: row.statDate,
        platform: row.platform,
        plannedCount: row.planned,
        validCount: row.valid,
      });
    }
    return { window, platforms, rows: collectionRows };
  }
}
