import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { stripMarkdownSyntax } from './analysis-validator';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  like,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
  geoAnswerTexts,
  geoBrands,
  geoCompanies,
  geoCompetitorMentionGapDaily,
  geoConcerns,
  geoMentionRunProduct,
  geoConditionalRankDaily,
  geoFirstRankCoverageDaily,
  geoMentionRate,
  geoOpportunityDaily,
  geoPlatformCoverageDaily,
  geoProductAttitudeDaily,
  geoProductProfiles,
  geoProducts,
  geoRecommendationRateDaily,
  geoRecommendationWinRateDaily,
  geoTop3CoverageDaily,
  geoVoiceShareDaily,
} from '@server/database/schema';
import {
  GEO_FACTS_CALIBER_VERSION,
  GEO_METRIC_LABELS,
  type GeoAnalyzeCompetitorRow,
  type GeoAnalyzeMetric,
  type GeoAnalyzeOpportunity,
  type GeoAnalyzeProfile,
  type GeoAttitudeDistribution,
  type GeoConcernSample,
  type GeoFacts,
  type GeoMetricGroup,
  type GeoMetricKey,
  type GeoQuoteCandidate,
} from '@shared/api.interface';

import { CitationStatsService } from '@server/modules/citation-stats/citation-stats.service';

interface WindowRange {
  start: string;
  end: string;
}

interface MonthRange {
  start: string;
  end: string;
}

interface MetricConditionTarget {
  productId: AnyPgColumn;
  statDate: AnyPgColumn;
}

const PLATFORM_LABELS: Record<string, string> = {
  qwen: '通义千问',
  doubao: '豆包',
  deepseek: 'DeepSeek',
  yuanbao: '腾讯元宝',
};

const METRIC_GROUPS: Record<GeoMetricKey, GeoMetricGroup> = {
  brandMentionRate: '品牌可见度',
  concernCoverageRate: '品牌可见度',
  crossPlatformCoverage: '品牌可见度',
  recommendRate: '推荐与位置',
  conditionalAvgRank: '推荐与位置',
  top3CoverageRate: '推荐与位置',
  firstRankRate: '推荐与位置',
  competitorMentionGap: '竞品与声量份额',
  voiceShare: '竞品与声量份额',
  recommendWinRate: '竞品与声量份额',
  sourceDistribution: '来源、认知与机会',
  attitudeDistribution: '来源、认知与机会',
  opportunityList: '来源、认知与机会',
};

const intSum = (column: AnyPgColumn) =>
  sql<number>`coalesce(sum(${column}), 0)::int`;
const distinctCount = (column: AnyPgColumn) =>
  sql<number>`count(distinct ${column})::int`;
const mentionedPromptCount = (
  mention: AnyPgColumn,
  prompt: AnyPgColumn,
) =>
  sql<number>`count(distinct case when coalesce(${mention}, 0) > 0 then ${prompt} end)::int`;
const dateMin = (column: AnyPgColumn) =>
  sql<string | null>`to_char(min(${column}), 'YYYY-MM-DD')`;
const dateMax = (column: AnyPgColumn) =>
  sql<string | null>`to_char(max(${column}), 'YYYY-MM-DD')`;

const roundTo1 = (value: number): number => Math.round(value * 10) / 10;

/** 百分比率：分子/分母 * 100，保留 1 位小数；分母为 0 记 0 */
const percent = (numerator: number, denominator: number): number =>
  denominator > 0 ? roundTo1((numerator / denominator) * 100) : 0;

const percentText = (value: number): string => `${value.toFixed(1)}%`;

const toMonthRange = (month: string): MonthRange => {
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const pad = (value: number): string => String(value).padStart(2, '0');
  return {
    start: `${year}-${pad(monthNumber)}-01`,
    end: `${year}-${pad(monthNumber)}-${pad(lastDay)}`,
  };
};

const toMonthLabel = (month: string): string => {
  const [yearText, monthText] = month.split('-');
  return `${yearText}年${Number(monthText)}月`;
};

const toPlatformLabel = (platform: string): string =>
  PLATFORM_LABELS[platform] ?? platform;

const toConcernTypeLabel = (type: number | null): string =>
  type === null || type === undefined ? '未分类' : `类型${type}`;

const toText = (value: string | null): string => value ?? '';

@Injectable()
export class FactsService {
  private readonly logger = new Logger(FactsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly citationStatsService: CitationStatsService,
  ) {}

  async computeFacts(
    category: string,
    month: string,
    customRange?: MonthRange,
  ): Promise<GeoFacts> {
    const range = customRange ?? toMonthRange(month);
    const product = await this.resolveProduct(category);
    if (!product.ids.length) {
      throw new BadRequestException('该分析范围无监测数据');
    }

    const window = await this.resolveWindow(product.ids, range);
    if (!window) {
      throw new BadRequestException('该分析范围无监测数据');
    }

    const profile = await this.loadProfile(category);

    const rateWhere = this.metricCondition(geoMentionRate, product.ids, window);
    const recommendWhere = this.metricCondition(
      geoRecommendationRateDaily,
      product.ids,
      window,
    );
    const rankWhere = this.metricCondition(
      geoConditionalRankDaily,
      product.ids,
      window,
    );
    const top3Where = this.metricCondition(
      geoTop3CoverageDaily,
      product.ids,
      window,
    );
    const firstWhere = this.metricCondition(
      geoFirstRankCoverageDaily,
      product.ids,
      window,
    );
    const winWhere = this.metricCondition(
      geoRecommendationWinRateDaily,
      product.ids,
      window,
    );
    const attitudeWhere = this.metricCondition(
      geoProductAttitudeDaily,
      product.ids,
      window,
    );
    const opportunityWhere = this.metricCondition(
      geoOpportunityDaily,
      product.ids,
      window,
    );
    const gapWhere = and(
      inArray(geoCompetitorMentionGapDaily.primaryProductId, product.ids),
      gte(geoCompetitorMentionGapDaily.statDate, window.start),
      lte(geoCompetitorMentionGapDaily.statDate, window.end),
    )!;
    const voiceWhere = and(
      gte(geoVoiceShareDaily.statDate, window.start),
      lte(geoVoiceShareDaily.statDate, window.end),
    )!;
    const platformTotalWhere = and(
      gte(geoPlatformCoverageDaily.statDate, window.start),
      lte(geoPlatformCoverageDaily.statDate, window.end),
    )!;

    const [
      rateRows,
      platformRows,
      platformTotalRows,
      recommendRows,
      rankRows,
      top3Rows,
      firstRows,
      winRows,
      attitudeRows,
      gapRows,
      voiceRows,
      opportunityRows,
      concernRows,
    ] = await Promise.all([
      this.db
        .select({
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
          promptTotal: distinctCount(geoMentionRate.promptId),
          promptMentioned: mentionedPromptCount(
            geoMentionRate.mentionCount,
            geoMentionRate.promptId,
          ),
        })
        .from(geoMentionRate)
        .where(rateWhere),
      this.db
        .select({
          platform: geoMentionRate.platform,
          valid: intSum(geoMentionRate.validAnswerCount),
        })
        .from(geoMentionRate)
        .where(rateWhere)
        .groupBy(geoMentionRate.platform)
        .orderBy(desc(intSum(geoMentionRate.validAnswerCount))),
      this.db
        .select({ platform: geoPlatformCoverageDaily.platform })
        .from(geoPlatformCoverageDaily)
        .where(platformTotalWhere)
        .groupBy(geoPlatformCoverageDaily.platform),
      this.db
        .select({
          recommended: intSum(geoRecommendationRateDaily.recommendedCount),
          valid: intSum(geoRecommendationRateDaily.validAnswerCount),
        })
        .from(geoRecommendationRateDaily)
        .where(recommendWhere),
      this.db
        .select({
          rankSum: intSum(geoConditionalRankDaily.rankSum),
          ranked: intSum(geoConditionalRankDaily.rankedAnswerCount),
        })
        .from(geoConditionalRankDaily)
        .where(rankWhere),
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
        .where(attitudeWhere),
      this.db
        .select({
          productId: geoCompetitorMentionGapDaily.productId,
          productName: geoCompetitorMentionGapDaily.productName,
          mention: intSum(geoCompetitorMentionGapDaily.mentionCount),
          valid: intSum(geoCompetitorMentionGapDaily.validAnswerCount),
        })
        .from(geoCompetitorMentionGapDaily)
        .where(gapWhere)
        .groupBy(
          geoCompetitorMentionGapDaily.productId,
          geoCompetitorMentionGapDaily.productName,
        ),
      this.db
        .select({
          productName: geoVoiceShareDaily.productName,
          mention: intSum(geoVoiceShareDaily.mentionCount),
        })
        .from(geoVoiceShareDaily)
        .where(voiceWhere)
        .groupBy(geoVoiceShareDaily.productName)
        .orderBy(desc(intSum(geoVoiceShareDaily.mentionCount))),
      this.db
        .select({
          concern: geoOpportunityDaily.concernName,
          platform: geoOpportunityDaily.platform,
          opportunity: intSum(geoOpportunityDaily.opportunityCount),
          valid: intSum(geoOpportunityDaily.validAnswerCount),
        })
        .from(geoOpportunityDaily)
        .where(opportunityWhere)
        .groupBy(geoOpportunityDaily.concernName, geoOpportunityDaily.platform)
        .orderBy(desc(intSum(geoOpportunityDaily.opportunityCount)))
        .limit(6),
      this.loadConcernRows(product.ids),
    ]);

    const validTotal = rateRows[0]?.valid ?? 0;
    if (validTotal <= 0) {
      throw new BadRequestException('该分析范围无监测数据');
    }

    const mentionNumerator = rateRows[0]?.mention ?? 0;
    const promptTotal = rateRows[0]?.promptTotal ?? 0;
    const promptMentioned = rateRows[0]?.promptMentioned ?? 0;
    const brandMentionRate = percent(mentionNumerator, validTotal);
    const concernCoverageRate = percent(promptMentioned, promptTotal);

    const mentionedPlatforms = platformRows.filter(
      (row) => (row.platform ?? '') !== '',
    ).length;
    const coveredPlatforms = await this.countMentionedPlatforms(
      product.ids,
      window,
    );
    const totalPlatforms = platformTotalRows.length;
    const crossPlatformCoverage = percent(coveredPlatforms, totalPlatforms);

    const recommendNumerator = recommendRows[0]?.recommended ?? 0;
    const recommendDenominator = recommendRows[0]?.valid ?? 0;
    const recommendRate = percent(recommendNumerator, recommendDenominator);

    const rankSum = rankRows[0]?.rankSum ?? 0;
    const rankedCount = rankRows[0]?.ranked ?? 0;
    const conditionalAvgRank =
      rankedCount > 0 ? roundTo1(rankSum / rankedCount) : 0;

    const top3Numerator = top3Rows[0]?.top3 ?? 0;
    const top3Denominator = top3Rows[0]?.valid ?? 0;
    const top3CoverageRate = percent(top3Numerator, top3Denominator);

    const firstNumerator = firstRows[0]?.first ?? 0;
    const firstDenominator = firstRows[0]?.valid ?? 0;
    const firstRankRate = percent(firstNumerator, firstDenominator);

    const winNumerator = winRows[0]?.win ?? 0;
    const winDenominator = winRows[0]?.comparable ?? 0;
    const recommendWinRate = percent(winNumerator, winDenominator);

    const attitude: GeoAttitudeDistribution = {
      positive: attitudeRows[0]?.positive ?? 0,
      neutral: attitudeRows[0]?.neutral ?? 0,
      negative: attitudeRows[0]?.negative ?? 0,
      mixed: attitudeRows[0]?.mixed ?? 0,
      evaluable: attitudeRows[0]?.evaluable ?? 0,
      rates: { positive: 0, neutral: 0, negative: 0, mixed: 0 },
    };
    const evaluable = attitude.evaluable;
    attitude.rates = {
      positive: percent(attitude.positive, evaluable),
      neutral: percent(attitude.neutral, evaluable),
      negative: percent(attitude.negative, evaluable),
      mixed: percent(attitude.mixed, evaluable),
    };

    const sourceDistribution = await this.citationStatsService.compute(
      category,
      window.start,
      window.end,
    );

    const opportunities: GeoAnalyzeOpportunity[] = opportunityRows.map(
      (row) => ({
        concern: toText(row.concern),
        platform: toPlatformLabel(toText(row.platform)),
        opportunityCount: row.opportunity,
        validAnswerCount: row.valid,
      }),
    );

    const voiceTotal = voiceRows.reduce(
      (sum: number, row) => sum + row.mention,
      0,
    );
    const ownNameSet = new Set(product.names);
    const ownVoiceMention = voiceRows
      .filter((row) => ownNameSet.has(row.productName ?? ''))
      .reduce((sum: number, row) => sum + row.mention, 0);
    const voiceShare = percent(ownVoiceMention, voiceTotal);

    const ownIdSet = new Set(product.ids);
    const competitorCandidates = [...gapRows]
      .filter((row) => {
        const productId = row.productId ?? '';
        return (
          productId !== '' &&
          !ownIdSet.has(productId) &&
          (row.productName ?? '') !== ''
        );
      })
      .sort((left, right) => right.mention - left.mention)
      .map((row) => row.productName ?? '')
      .filter((name, index, list) => list.indexOf(name) === index)
      .slice(0, 6);

    const competitorContext = await this.loadCompetitorContext(
      competitorCandidates,
      product.names,
      voiceTotal,
      window,
    );

    const gapCandidates = gapRows
      .filter((row) => {
        const productId = row.productId ?? '';
        return (
          productId !== '' &&
          !ownIdSet.has(productId) &&
          (row.productName ?? '') !== ''
        );
      })
      .map((row) => ({
        name: row.productName ?? '',
        rate: percent(row.mention, row.valid),
      }));
    let competitorMentionGap = brandMentionRate;
    let competitorMentionGapNote =
      '未监测到竞品提及数据，差值为本品提及率本身';
    if (gapCandidates.length) {
      const strongest = gapCandidates.reduce((best, current) =>
        current.rate > best.rate ? current : best,
      );
      competitorMentionGap = roundTo1(brandMentionRate - strongest.rate);
      competitorMentionGapNote = `与提及率最高竞品 ${strongest.name}（${percentText(strongest.rate)}）的差值`;
    }
    if (competitorContext.unresolvedNames.length) {
      competitorMentionGapNote += `；竞品 ${competitorContext.unresolvedNames.join('、')} 未匹配到产品档案，相关指标记 0`;
    }

    const ownRow: GeoAnalyzeCompetitorRow = {
      name: product.names.length ? product.names.join(' / ') : category,
      company: competitorContext.ownCompany,
      brandMentionRate,
      voiceShare,
      recommendRate,
      top3CoverageRate,
      concernCoverageRate,
      positiveAttitudeRate: attitude.rates.positive,
      own: true,
    };
    const competitorRows: GeoAnalyzeCompetitorRow[] =
      competitorContext.rows;

    const metrics: GeoAnalyzeMetric[] = [
      this.toMetric(
        'brandMentionRate',
        percentText(brandMentionRate),
        mentionNumerator,
        validTotal,
        '分子为品牌被提及的有效回答数，分母为监测有效回答总数',
      ),
      this.toMetric(
        'concernCoverageRate',
        percentText(concernCoverageRate),
        promptMentioned,
        promptTotal,
        '分子为品牌被提及的问题数（prompt 去重），分母为监测问题总数',
      ),
      this.toMetric(
        'crossPlatformCoverage',
        percentText(crossPlatformCoverage),
        coveredPlatforms,
        totalPlatforms,
        `分子为品牌被提及的平台数（${coveredPlatforms} 个），分母为监测平台总数（${totalPlatforms} 个）`,
      ),
      this.toMetric(
        'recommendRate',
        percentText(recommendRate),
        recommendNumerator,
        recommendDenominator,
        '分子为明确推荐回答数，分母为监测有效回答总数',
      ),
      this.toMetric(
        'conditionalAvgRank',
        conditionalAvgRank.toFixed(1),
        rankSum,
        rankedCount,
        '仅统计给出排名的回答，数值为平均排名（越小越靠前），非百分比',
      ),
      this.toMetric(
        'top3CoverageRate',
        percentText(top3CoverageRate),
        top3Numerator,
        top3Denominator,
        '分子为进入推荐前三的有效回答数，分母为监测有效回答总数',
      ),
      this.toMetric(
        'firstRankRate',
        percentText(firstRankRate),
        firstNumerator,
        firstDenominator,
        '分子为被列为首位推荐的有效回答数，分母为监测有效回答总数',
      ),
      this.toMetric(
        'competitorMentionGap',
        `${competitorMentionGap >= 0 ? '+' : ''}${competitorMentionGap.toFixed(1)}%`,
        mentionNumerator,
        validTotal,
        competitorMentionGapNote,
      ),
      this.toMetric(
        'voiceShare',
        percentText(voiceShare),
        ownVoiceMention,
        voiceTotal,
        '分子为本品提及声量，分母为同窗口内全部监测品牌提及声量之和',
      ),
      this.toMetric(
        'recommendWinRate',
        percentText(recommendWinRate),
        winNumerator,
        winDenominator,
        '分子为与其他品牌同场对比中胜出的回答数，分母为可对比回答总数',
      ),
      this.toMetric(
        'sourceDistribution',
        `${sourceDistribution.citationTotal} 次引用`,
        null,
        null,
        `按去重“回答—URL”引用对统计（合并四大AI平台，不按平台分组）：${
          sourceDistribution.items.length
            ? sourceDistribution.items
                .slice(0, 3)
                .map((item) => `${item.label} ${item.count}次（${percentText(item.share)}）`)
                .join('、')
            : '本期暂无有效引用链接'
        }`,
      ),
      this.toMetric(
        'attitudeDistribution',
        this.toAttitudeValueText(attitude.rates),
        null,
        null,
        `正向 ${percentText(attitude.rates.positive)}、中性 ${percentText(attitude.rates.neutral)}、负向 ${percentText(attitude.rates.negative)}、混合 ${percentText(attitude.rates.mixed)}，可评估回答 ${evaluable} 条`,
      ),
      this.toMetric(
        'opportunityList',
        `${opportunities.length} 项`,
        null,
        null,
        '按 opportunity_count 降序取前 6 条未覆盖机会，含问题、平台、机会次数与有效回答数',
      ),
    ];

    const metricMap = new Map<GeoMetricKey, GeoAnalyzeMetric>();
    metrics.forEach((metric: GeoAnalyzeMetric) => metricMap.set(metric.key, metric));
    const heroKeys: readonly GeoMetricKey[] = [
      'brandMentionRate',
      'recommendRate',
      'concernCoverageRate',
      'firstRankRate',
      'voiceShare',
    ];
    const heroMetrics: GeoAnalyzeMetric[] = heroKeys
      .map((key) => metricMap.get(key))
      .filter((metric): metric is GeoAnalyzeMetric => metric !== undefined);

    const concernSamples = this.pickConcernSamples(concernRows);

    this.logger.log(
      `facts computed for ${category} ${month}: window ${window.start}~${window.end}, products ${product.names.length}, platforms ${mentionedPlatforms}`,
    );

    return {
      category,
      month,
      monthLabel: toMonthLabel(month),
      caliberVersion: GEO_FACTS_CALIBER_VERSION,
      citationTotal: sourceDistribution.citationTotal,
      window,
      productNames: product.names,
      profile,
      heroMetrics,
      metrics,
      sourceDistribution: sourceDistribution.items,
      attitudeDistribution: attitude,
      competitors: [ownRow, ...competitorRows],
      opportunities,
      concernSamples,
    };
  }

  private toMetric(
    key: GeoMetricKey,
    valueText: string,
    numerator: number | null,
    denominator: number | null,
    note: string,
  ): GeoAnalyzeMetric {
    return {
      key,
      label: GEO_METRIC_LABELS[key],
      group: METRIC_GROUPS[key],
      valueText,
      numerator,
      denominator,
      note,
    };
  }

  private toAttitudeValueText(
    rates: GeoAttitudeDistribution['rates'],
  ): string {
    const entries: Array<{ name: string; rate: number }> = [
      { name: '正向', rate: rates.positive },
      { name: '中性', rate: rates.neutral },
      { name: '负向', rate: rates.negative },
      { name: '混合', rate: rates.mixed },
    ];
    const dominant = entries.reduce((best, current) =>
      current.rate > best.rate ? current : best,
    );
    return `${dominant.name}主导`;
  }

  private metricCondition(
    table: MetricConditionTarget,
    ids: string[],
    window: WindowRange,
  ) {
    return and(
      ids.length ? inArray(table.productId, ids) : sql`false`,
      gte(table.statDate, window.start),
      lte(table.statDate, window.end),
    )!;
  }

  private async resolveProduct(
    category: string,
  ): Promise<{ ids: string[]; names: string[] }> {
    const exact = await this.db
      .select({ productId: geoProducts.productId, name: geoProducts.name })
      .from(geoProducts)
      .where(and(isNull(geoProducts.delFlg), eq(geoProducts.name, category)));
    if (exact.length) return this.toProductRefs(exact);

    const brandExact = await this.db
      .select({ brandId: geoBrands.brandId })
      .from(geoBrands)
      .where(and(isNull(geoBrands.delFlg), eq(geoBrands.name, category)));
    let brandIds = brandExact
      .map((row) => row.brandId)
      .filter((id): id is string => !!id);

    if (!brandIds.length) {
      const segments = category
        .split('&')
        .map((segment: string) => segment.trim())
        .filter(Boolean);
      const conditions = segments.length
        ? segments.map((segment: string) => like(geoBrands.name, `%${segment}%`))
        : [eq(geoBrands.name, category)];
      const brands = await this.db
        .select({ brandId: geoBrands.brandId })
        .from(geoBrands)
        .where(and(isNull(geoBrands.delFlg), or(...conditions)));
      brandIds = brands
        .map((row) => row.brandId)
        .filter((id): id is string => !!id);
    }

    if (!brandIds.length) return { ids: [], names: [] };

    const rows = await this.db
      .select({ productId: geoProducts.productId, name: geoProducts.name })
      .from(geoProducts)
      .where(
        and(isNull(geoProducts.delFlg), inArray(geoProducts.brandId, brandIds)),
      );
    return this.toProductRefs(rows);
  }

  private toProductRefs(
    rows: Array<{ productId: string | null; name: string | null }>,
  ): { ids: string[]; names: string[] } {
    return {
      ids: rows
        .map((row) => row.productId)
        .filter((id): id is string => !!id),
      names: rows
        .map((row) => row.name ?? '')
        .filter((name: string) => name !== ''),
    };
  }

  private async resolveWindow(
    ids: string[],
    range: MonthRange,
  ): Promise<WindowRange | null> {
    const [mentionRow, top3Row, firstRow, recommendRow, voiceRow, platformRow] =
      await Promise.all([
        this.db
          .select({
            start: dateMin(geoMentionRate.statDate),
            end: dateMax(geoMentionRate.statDate),
          })
          .from(geoMentionRate)
          .where(
            and(
              inArray(geoMentionRate.productId, ids),
              gte(geoMentionRate.statDate, range.start),
              lte(geoMentionRate.statDate, range.end),
            ),
          ),
        this.db
          .select({
            start: dateMin(geoTop3CoverageDaily.statDate),
            end: dateMax(geoTop3CoverageDaily.statDate),
          })
          .from(geoTop3CoverageDaily)
          .where(
            and(
              inArray(geoTop3CoverageDaily.productId, ids),
              gte(geoTop3CoverageDaily.statDate, range.start),
              lte(geoTop3CoverageDaily.statDate, range.end),
            ),
          ),
        this.db
          .select({
            start: dateMin(geoFirstRankCoverageDaily.statDate),
            end: dateMax(geoFirstRankCoverageDaily.statDate),
          })
          .from(geoFirstRankCoverageDaily)
          .where(
            and(
              inArray(geoFirstRankCoverageDaily.productId, ids),
              gte(geoFirstRankCoverageDaily.statDate, range.start),
              lte(geoFirstRankCoverageDaily.statDate, range.end),
            ),
          ),
        this.db
          .select({
            start: dateMin(geoRecommendationRateDaily.statDate),
            end: dateMax(geoRecommendationRateDaily.statDate),
          })
          .from(geoRecommendationRateDaily)
          .where(
            and(
              inArray(geoRecommendationRateDaily.productId, ids),
              gte(geoRecommendationRateDaily.statDate, range.start),
              lte(geoRecommendationRateDaily.statDate, range.end),
            ),
          ),
        this.db
          .select({
            start: dateMin(geoVoiceShareDaily.statDate),
            end: dateMax(geoVoiceShareDaily.statDate),
          })
          .from(geoVoiceShareDaily)
          .where(
            and(
              inArray(geoVoiceShareDaily.productId, ids),
              gte(geoVoiceShareDaily.statDate, range.start),
              lte(geoVoiceShareDaily.statDate, range.end),
            ),
          ),
        this.db
          .select({
            start: dateMin(geoPlatformCoverageDaily.statDate),
            end: dateMax(geoPlatformCoverageDaily.statDate),
          })
          .from(geoPlatformCoverageDaily)
          .where(
            and(
              inArray(geoPlatformCoverageDaily.productId, ids),
              gte(geoPlatformCoverageDaily.statDate, range.start),
              lte(geoPlatformCoverageDaily.statDate, range.end),
            ),
          ),
      ]);

    const rows = [mentionRow, top3Row, firstRow, recommendRow, voiceRow, platformRow];
    const starts = rows
      .map((item) => item[0]?.start)
      .filter((value): value is string => !!value);
    const ends = rows
      .map((item) => item[0]?.end)
      .filter((value): value is string => !!value);
    if (!starts.length || !ends.length) return null;
    starts.sort();
    ends.sort();
    return { start: starts[0], end: ends[ends.length - 1] };
  }

  /** 截断到产品在监测数据内的实际窗口，供 startTask 预对齐入行窗口 */
  async resolveActualWindow(
    category: string,
    range: MonthRange,
  ): Promise<WindowRange | null> {
    const product = await this.resolveProduct(category);
    if (!product.ids.length) return null;
    return this.resolveWindow(product.ids, range);
  }

  /**
   * 候选真实回答取样：该产品相关运行在窗口内的回答正文，
   * 按是否提及我方品牌/通用名分两组随机取样，供模型选择问题卡摘录。
   */
  async loadQuoteCandidates(
    category: string,
    window: WindowRange,
  ): Promise<GeoQuoteCandidate[]> {
    const product = await this.resolveProduct(category);
    const productIds = product.ids;
    const productNames = product.names;
    if (!productIds.length) return [];
    const runRows = await this.db
      .selectDistinct({ runId: geoMentionRunProduct.runId })
      .from(geoMentionRunProduct)
      .where(inArray(geoMentionRunProduct.productId, productIds));
    const runIds = runRows
      .map((row) => row.runId)
      .filter((id): id is string => !!id);
    if (!runIds.length) return [];

    const uniqueTerms: string[] = [];
    for (const term of [
      ...category
        .split(/[&＆]/u)
        .map((segment: string) => segment.replace(/®/gu, '').trim())
        .filter((segment: string) => segment.length >= 2),
      ...productNames,
    ]) {
      if (term && !uniqueTerms.includes(term)) {
        uniqueTerms.push(term);
      }
    }
    const terms = uniqueTerms;
    const windowFilter = sql`(${geoAnswerTexts.citedAt})::date >= ${window.start} and (${geoAnswerTexts.citedAt})::date <= ${window.end}`;
    const baseWhere = and(
      inArray(geoAnswerTexts.runId, runIds),
      windowFilter,
    );

    const toCandidate = (
      row: {
        attemptId: string | null;
        platform: string | null;
        question: string | null;
        answer: string | null;
      },
    ): GeoQuoteCandidate => ({
      answerId: row.attemptId ?? '',
      platform: row.platform ?? '',
      question: (row.question ?? '').slice(0, 200),
      answer: stripMarkdownSyntax(row.answer ?? '').slice(0, 500),
    });

    let mentioned: GeoQuoteCandidate[] = [];
    let notMentioned: GeoQuoteCandidate[] = [];
    if (terms.length) {
      const mentionedRows = await this.db
        .select({
          attemptId: geoAnswerTexts.attemptId,
          platform: geoAnswerTexts.platform,
          question: geoAnswerTexts.question,
          answer: geoAnswerTexts.answer,
        })
        .from(geoAnswerTexts)
        .where(
          and(
            baseWhere,
            or(
              ...terms.map((term: string) =>
                ilike(geoAnswerTexts.answer, `%${term}%`),
              ),
            ),
          ),
        )
        .orderBy(sql`random()`)
        .limit(8);
      mentioned = mentionedRows.map(toCandidate);

      const notMentionedRows = await this.db
        .select({
          attemptId: geoAnswerTexts.attemptId,
          platform: geoAnswerTexts.platform,
          question: geoAnswerTexts.question,
          answer: geoAnswerTexts.answer,
        })
        .from(geoAnswerTexts)
        .where(
          and(
            baseWhere,
            sql`not (${sql.join(
              terms.map((term: string) => sql`${geoAnswerTexts.answer} ilike ${`%${term}%`}`),
              sql` or `,
            )})`,
          ),
        )
        .orderBy(sql`random()`)
        .limit(6);
      notMentioned = notMentionedRows.map(toCandidate);
    } else {
      const rows = await this.db
        .select({
          attemptId: geoAnswerTexts.attemptId,
          platform: geoAnswerTexts.platform,
          question: geoAnswerTexts.question,
          answer: geoAnswerTexts.answer,
        })
        .from(geoAnswerTexts)
        .where(baseWhere)
        .orderBy(sql`random()`)
        .limit(10);
      mentioned = rows.map(toCandidate);
    }

    this.logger.log(
      `quote candidates: ${mentioned.length} mentioned, ${notMentioned.length} not mentioned`,
    );
    return [...mentioned, ...notMentioned].filter(
      (candidate) => candidate.answerId !== '',
    );
  }

  private async countMentionedPlatforms(
    ids: string[],
    window: WindowRange,
  ): Promise<number> {
    const rows = await this.db
      .select({
        platform: geoPlatformCoverageDaily.platform,
        mentioned: intSum(geoPlatformCoverageDaily.mentionedRunCount),
      })
      .from(geoPlatformCoverageDaily)
      .where(this.metricCondition(geoPlatformCoverageDaily, ids, window))
      .groupBy(geoPlatformCoverageDaily.platform);
    return rows.filter((row) => row.mentioned > 0).length;
  }

  private async loadProfile(category: string): Promise<GeoAnalyzeProfile> {
    const [row] = await this.db
      .select()
      .from(geoProductProfiles)
      .where(eq(geoProductProfiles.category, category))
      .limit(1);
    if (!row) {
      return {
        category,
        brandName: category,
        commonName: '',
        productCategory: '',
        indication: '',
        dosage: '',
        manufacturer: '',
        features: '',
        sources: '',
      };
    }
    return {
      category,
      brandName: toText(row.brandName) || category,
      commonName: toText(row.commonName),
      productCategory: toText(row.productCategory),
      indication: toText(row.indication),
      dosage: toText(row.dosage),
      manufacturer: toText(row.manufacturer),
      features: toText(row.features),
      sources: toText(row.sources),
    };
  }

  private async loadConcernRows(ids: string[]): Promise<
    Array<{ name: string | null; type: number | null }>
  > {
    const rows = await this.db
      .select({ name: geoConcerns.name, type: geoConcerns.type })
      .from(geoConcerns)
      .where(
        and(
          isNull(geoConcerns.delFlg),
          ids.length ? inArray(geoConcerns.productId, ids) : sql`true`,
        ),
      )
      .orderBy(asc(geoConcerns.type), asc(geoConcerns.name))
      .limit(80);
    if (rows.length) return rows;
    return this.db
      .select({ name: geoConcerns.name, type: geoConcerns.type })
      .from(geoConcerns)
      .where(isNull(geoConcerns.delFlg))
      .orderBy(asc(geoConcerns.type), asc(geoConcerns.name))
      .limit(80);
  }

  private pickConcernSamples(
    rows: Array<{ name: string | null; type: number | null }>,
  ): GeoConcernSample[] {
    const samples: GeoConcernSample[] = [];
    const usedTypes = new Set<string>();
    for (const row of rows) {
      if (samples.length >= 8) break;
      const concernType = toConcernTypeLabel(row.type);
      if (usedTypes.has(concernType)) continue;
      usedTypes.add(concernType);
      samples.push({ name: toText(row.name), concernType });
    }
    if (samples.length >= 8) return samples;
    const usedNames = new Set(samples.map((item) => item.name));
    for (const row of rows) {
      if (samples.length >= 8) break;
      const name = toText(row.name);
      if (usedNames.has(name)) continue;
      usedNames.add(name);
      samples.push({ name, concernType: toConcernTypeLabel(row.type) });
    }
    return samples;
  }

  private async loadCompetitorContext(
    names: string[],
    ownNames: string[],
    voiceTotal: number,
    window: WindowRange,
  ): Promise<{
    rows: GeoAnalyzeCompetitorRow[];
    unresolvedNames: string[];
    ownCompany: string;
  }> {
    const ownNameList = ownNames.filter((name: string) => name !== '');
    if (!names.length) {
      const ownCompany = await this.loadCompany(ownNameList);
      return { rows: [], unresolvedNames: [], ownCompany };
    }
    const productRows = await this.db
      .select({ productId: geoProducts.productId, name: geoProducts.name })
      .from(geoProducts)
      .where(and(isNull(geoProducts.delFlg), inArray(geoProducts.name, names)));

    const idByName = new Map<string, string>();
    productRows.forEach((row) => {
      if (row.name && row.productId) idByName.set(row.name, row.productId);
    });
    const competitorIds = names
      .map((name) => idByName.get(name))
      .filter((id): id is string => !!id);
    const unresolvedNames = names.filter((name) => !idByName.has(name));
    const companyMap = await this.loadCompanyMap([...names, ...ownNameList]);
    const ownCompany =
      ownNameList
        .map((name: string) => companyMap.get(name))
        .find((value): value is string => !!value) ?? '';

    if (!competitorIds.length) {
      this.logger.warn(
        `competitor product profiles not found for ${names.join('、')}`,
      );
      return {
        rows: names.map((name) =>
          this.emptyCompetitorRow(name, companyMap.get(name) ?? ''),
        ),
        unresolvedNames,
        ownCompany,
      };
    }

    const mentionWhere = and(
      inArray(geoMentionRate.productId, competitorIds),
      gte(geoMentionRate.statDate, window.start),
      lte(geoMentionRate.statDate, window.end),
    )!;
    const recommendWhere = and(
      inArray(geoRecommendationRateDaily.productId, competitorIds),
      gte(geoRecommendationRateDaily.statDate, window.start),
      lte(geoRecommendationRateDaily.statDate, window.end),
    )!;
    const top3Where = and(
      inArray(geoTop3CoverageDaily.productId, competitorIds),
      gte(geoTop3CoverageDaily.statDate, window.start),
      lte(geoTop3CoverageDaily.statDate, window.end),
    )!;
    const voiceWhere = and(
      inArray(geoVoiceShareDaily.productId, competitorIds),
      gte(geoVoiceShareDaily.statDate, window.start),
      lte(geoVoiceShareDaily.statDate, window.end),
    )!;
    const attitudeWhere = and(
      inArray(geoProductAttitudeDaily.productId, competitorIds),
      gte(geoProductAttitudeDaily.statDate, window.start),
      lte(geoProductAttitudeDaily.statDate, window.end),
    )!;

    const [mentionRows, recommendRows, top3Rows, voiceRows, attitudeRows] =
      await Promise.all([
        this.db
          .select({
            productId: geoMentionRate.productId,
            mention: intSum(geoMentionRate.mentionCount),
            valid: intSum(geoMentionRate.validAnswerCount),
            promptTotal: distinctCount(geoMentionRate.promptId),
            promptMentioned: mentionedPromptCount(
              geoMentionRate.mentionCount,
              geoMentionRate.promptId,
            ),
          })
          .from(geoMentionRate)
          .where(mentionWhere)
          .groupBy(geoMentionRate.productId),
        this.db
          .select({
            productId: geoRecommendationRateDaily.productId,
            recommended: intSum(geoRecommendationRateDaily.recommendedCount),
            valid: intSum(geoRecommendationRateDaily.validAnswerCount),
          })
          .from(geoRecommendationRateDaily)
          .where(recommendWhere)
          .groupBy(geoRecommendationRateDaily.productId),
        this.db
          .select({
            productId: geoTop3CoverageDaily.productId,
            top3: intSum(geoTop3CoverageDaily.top3Count),
            valid: intSum(geoTop3CoverageDaily.validAnswerCount),
          })
          .from(geoTop3CoverageDaily)
          .where(top3Where)
          .groupBy(geoTop3CoverageDaily.productId),
        this.db
          .select({
            productId: geoVoiceShareDaily.productId,
            mention: intSum(geoVoiceShareDaily.mentionCount),
          })
          .from(geoVoiceShareDaily)
          .where(voiceWhere)
          .groupBy(geoVoiceShareDaily.productId),
        this.db
          .select({
            productId: geoProductAttitudeDaily.productId,
            positive: intSum(geoProductAttitudeDaily.positiveCount),
            evaluable: intSum(geoProductAttitudeDaily.evaluableCount),
          })
          .from(geoProductAttitudeDaily)
          .where(attitudeWhere)
          .groupBy(geoProductAttitudeDaily.productId),
      ]);

    const mentionMap = new Map<
      string,
      { mention: number; valid: number; promptTotal: number; promptMentioned: number }
    >();
    mentionRows.forEach((row) => {
      if (row.productId) {
        mentionMap.set(row.productId, {
          mention: row.mention,
          valid: row.valid,
          promptTotal: row.promptTotal,
          promptMentioned: row.promptMentioned,
        });
      }
    });
    const recommendMap = new Map<string, { recommended: number; valid: number }>();
    recommendRows.forEach((row) => {
      if (row.productId) {
        recommendMap.set(row.productId, {
          recommended: row.recommended,
          valid: row.valid,
        });
      }
    });
    const top3Map = new Map<string, { top3: number; valid: number }>();
    top3Rows.forEach((row) => {
      if (row.productId) {
        top3Map.set(row.productId, { top3: row.top3, valid: row.valid });
      }
    });
    const voiceMap = new Map<string, number>();
    voiceRows.forEach((row) => {
      if (row.productId) voiceMap.set(row.productId, row.mention);
    });
    const attitudeMap = new Map<string, { positive: number; evaluable: number }>();
    attitudeRows.forEach((row) => {
      if (row.productId) {
        attitudeMap.set(row.productId, {
          positive: row.positive,
          evaluable: row.evaluable,
        });
      }
    });

    const rows = names.map((name) => {
      const productId = idByName.get(name);
      const company = companyMap.get(name) ?? '';
      if (!productId) {
        return this.emptyCompetitorRow(name, company);
      }
      const mention = mentionMap.get(productId);
      const recommend = recommendMap.get(productId);
      const top3 = top3Map.get(productId);
      return {
        name,
        company,
        brandMentionRate: percent(mention?.mention ?? 0, mention?.valid ?? 0),
        voiceShare: percent(voiceMap.get(productId) ?? 0, voiceTotal),
        recommendRate: percent(
          recommend?.recommended ?? 0,
          recommend?.valid ?? 0,
        ),
        top3CoverageRate: percent(top3?.top3 ?? 0, top3?.valid ?? 0),
        concernCoverageRate: percent(
          mention?.promptMentioned ?? 0,
          mention?.promptTotal ?? 0,
        ),
        positiveAttitudeRate: percent(
          attitudeMap.get(productId)?.positive ?? 0,
          attitudeMap.get(productId)?.evaluable ?? 0,
        ),
        own: false,
      };
    });

    return { rows, unresolvedNames, ownCompany };
  }

  private async loadCompany(productNames: string[]): Promise<string> {
    if (!productNames.length) return '';
    const map = await this.loadCompanyMap(productNames);
    return (
      productNames
        .map((name: string) => map.get(name))
        .find((value): value is string => !!value) ?? ''
    );
  }

  private async loadCompanyMap(
    productNames: string[],
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (!productNames.length) return map;
    const rows = await this.db
      .select({ productName: geoProducts.name, companyName: geoCompanies.name })
      .from(geoProducts)
      .innerJoin(geoBrands, eq(geoProducts.brandId, geoBrands.brandId))
      .innerJoin(geoCompanies, eq(geoBrands.companyId, geoCompanies.companyId))
      .where(inArray(geoProducts.name, productNames));
    rows.forEach((row) => {
      if (row.productName && row.companyName) {
        map.set(row.productName, row.companyName);
      }
    });
    return map;
  }

  private emptyCompetitorRow(
    name: string,
    company: string,
  ): GeoAnalyzeCompetitorRow {
    return {
      name,
      company,
      brandMentionRate: 0,
      voiceShare: 0,
      recommendRate: 0,
      top3CoverageRate: 0,
      concernCoverageRate: 0,
      positiveAttitudeRate: 0,
      own: false,
    };
  }
}
