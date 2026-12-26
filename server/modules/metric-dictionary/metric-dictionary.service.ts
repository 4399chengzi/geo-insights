import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { and, asc, eq, gte, inArray, isNull, like, lte, or, sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { AnyPgColumn } from 'drizzle-orm/pg-core';
import { DRIZZLE_DATABASE } from '@lark-apaas/fullstack-nestjs-core';
import {
  geoBrands,
  geoConditionalRankDaily,
  geoCompetitorMentionGapDaily,
  geoFirstRankCoverageDaily,
  geoMentionRate,
  geoOpportunityDaily,
  geoPlatformCoverageDaily,
  geoProductAttitudeDaily,
  geoProducts,
  geoRecommendationRateDaily,
  geoRecommendationWinRateDaily,
  geoTop3CoverageDaily,
  geoVoiceShareDaily,
  metricDictionary,
} from '@server/database/schema';
import { METRIC_DIC_SEEDS } from './metric-dictionary.seeds';
import {
  type MetricDicCode,
  type MetricDicExample,
  type MetricDicGroup,
  type MetricDicItem,
  type MetricDictionaryResponse,
} from '@shared/api.interface';

interface MonthRange {
  start: string;
  end: string;
}

const DDL_STATEMENTS = `
CREATE TABLE IF NOT EXISTS metric_dictionary (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_code varchar(64) NOT NULL,
  metric_name varchar(100) NOT NULL,
  aliases_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  group_no integer NOT NULL,
  group_name varchar(50) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  priority varchar(8) NOT NULL,
  plain_definition text NOT NULL,
  definition text NOT NULL,
  business_value text NOT NULL,
  formula text NOT NULL,
  calculation_notes text NOT NULL,
  example_template text NOT NULL,
  data_source varchar(255) NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamp(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile,
  _updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_metric_dictionary_code ON metric_dictionary(metric_code);
ALTER TABLE metric_dictionary ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON metric_dictionary TO service_role USING (true);
CREATE POLICY "修改全部数据" ON metric_dictionary AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON metric_dictionary AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON metric_dictionary AS PERMISSIVE FOR ALL TO authenticated USING ((current_setting('app.user_id'::text) = ANY (ARRAY[]::text[])) AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text));
COMMENT ON COLUMN metric_dictionary.aliases_json IS '@type string[]';
`;

const roundTo1 = (value: number): number => Math.round(value * 10) / 10;
const percent = (numerator: number, denominator: number): number =>
  denominator > 0 ? roundTo1((numerator / denominator) * 100) : 0;
const percentText = (value: number): string => `${value.toFixed(1)}%`;
import { CitationStatsService } from '@server/modules/citation-stats/citation-stats.service';

const intSum = (column: AnyPgColumn) =>
  sql<number>`coalesce(sum(${column}), 0)::int`;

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

const toText = (value: string | null): string => value ?? '';

const PLATFORM_LABELS: Record<string, string> = {
  qwen: '通义千问',
  doubao: '豆包',
  deepseek: 'DeepSeek',
  yuanbao: '腾讯元宝',
};

const toPlatformLabel = (platform: string): string =>
  PLATFORM_LABELS[platform] ?? platform;

interface ProductRefs {
  ids: string[];
  names: string[];
}

interface QueryOptions {
  category?: string;
  month?: string;
  metricCode?: string;
  start?: string;
  end?: string;
}

@Injectable()
export class MetricDictionaryService {
  private readonly logger = new Logger(MetricDictionaryService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly citationStatsService: CitationStatsService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async getMetrics(
    options: QueryOptions,
  ): Promise<MetricDictionaryResponse> {
    await this.ensureMetricDictionarySeeded();

    const rows = await this.db
      .select()
      .from(metricDictionary)
      .where(eq(metricDictionary.enabled, true))
      .orderBy(asc(metricDictionary.groupNo), asc(metricDictionary.sortOrder));

    let category = options.category ?? '';
    let range: MonthRange | null = null;
    if (options.start && options.end) {
      range = { start: options.start, end: options.end };
    } else if (options.month) {
      range = toMonthRange(options.month);
    }
    let monthLabel = '';
    if (options.month) {
      monthLabel = toMonthLabel(options.month);
    } else if (range) {
      monthLabel = `${range.start}至${range.end}`;
    }

    let examples = new Map<string, MetricDicExample>();
    if (category && range) {
      try {
        const cached = await this.cache.wrap(
          `geo:metrics:examples:${category}|${range.start}|${range.end}|${monthLabel}`,
          async () =>
            Object.fromEntries(
              await this.buildExamples(category, range, monthLabel),
            ),
          60_000,
        );
        examples = new Map(Object.entries(cached));
      } catch (error) {
        this.logger.warn(
          `指标案例查询失败，仅返回定义: ${JSON.stringify(error)}`,
        );
      }
    }

    const filtered = options.metricCode
      ? rows.filter((row) => row.metricCode === options.metricCode)
      : rows;

    const items: MetricDicItem[] = filtered.map((row) => {
      const aliases = Array.isArray(row.aliasesJson)
        ? (row.aliasesJson as unknown[]).map((alias) => String(alias))
        : [];
      return {
        metric_code: row.metricCode as MetricDicCode,
        metric_name: row.metricName,
        aliases,
        group_no: row.groupNo,
        group_name: row.groupName,
        priority: row.priority === 'P0' ? 'P0' : 'P1',
        plain_definition: row.plainDefinition,
        definition: row.definition,
        business_value: row.businessValue,
        formula: row.formula,
        example:
          examples.get(row.metricCode) ?? { text: '', available: false },
      };
    });

    const groupMap = new Map<number, MetricDicGroup>();
    for (const item of items) {
      let group = groupMap.get(item.group_no);
      if (!group) {
        group = { group_no: item.group_no, group_name: item.group_name, metrics: [] };
        groupMap.set(item.group_no, group);
      }
      group.metrics.push(item);
    }

    return { groups: [...groupMap.values()].sort((a, b) => a.group_no - b.group_no) };
  }

  private seedChecked = false;

  async ensureMetricDictionarySeeded(): Promise<void> {
    if (this.seedChecked) return;
    const existing = await this.db.execute<{ exists: boolean }>(
      sql`select to_regclass('metric_dictionary') is not null as exists`,
    );
    if (!existing[0]?.exists) {
      await this.db.execute(sql.raw(DDL_STATEMENTS));
      this.logger.log('metric_dictionary 表不存在，已自动建表');
    }

    const seedRows = METRIC_DIC_SEEDS.map((seed) => ({
      metricCode: seed.metricCode,
      metricName: seed.metricName,
      aliasesJson: seed.aliases,
      groupNo: seed.groupNo,
      groupName: seed.groupName,
      sortOrder: seed.sortOrder,
      priority: seed.priority,
      plainDefinition: seed.plainDefinition,
      definition: seed.definition,
      businessValue: seed.businessValue,
      formula: seed.formula,
      calculationNotes: seed.calculationNotes,
      exampleTemplate: seed.exampleTemplate,
      dataSource: seed.dataSource,
      enabled: seed.enabled,
    }));

    const fillText = (column: AnyPgColumn) =>
      sql`coalesce(nullif(${column}, ''), excluded.${sql.raw(column.name)})`;
    const fillable = [
      metricDictionary.plainDefinition,
      metricDictionary.definition,
      metricDictionary.businessValue,
      metricDictionary.formula,
      metricDictionary.calculationNotes,
      metricDictionary.exampleTemplate,
      metricDictionary.dataSource,
      metricDictionary.metricName,
      metricDictionary.groupName,
      metricDictionary.priority,
    ];
    const missingCondition = sql.join(
      fillable.map(
        (column) => sql`coalesce(nullif(${column}, ''), '') = ''`,
      ),
      sql` or `,
    );

    await this.db
      .insert(metricDictionary)
      .values(seedRows)
      .onConflictDoUpdate({
        target: metricDictionary.metricCode,
        set: {
          metricName: fillText(metricDictionary.metricName),
          aliasesJson: sql`case when ${metricDictionary.aliasesJson} = '[]'::jsonb then excluded.aliases_json else ${metricDictionary.aliasesJson} end`,
          groupName: fillText(metricDictionary.groupName),
          priority: fillText(metricDictionary.priority),
          plainDefinition: fillText(metricDictionary.plainDefinition),
          definition: fillText(metricDictionary.definition),
          businessValue: fillText(metricDictionary.businessValue),
          formula: fillText(metricDictionary.formula),
          calculationNotes: fillText(metricDictionary.calculationNotes),
          exampleTemplate: fillText(metricDictionary.exampleTemplate),
          dataSource: fillText(metricDictionary.dataSource),
          updatedAt: sql`CURRENT_TIMESTAMP`,
        },
        setWhere: sql`(${missingCondition}) or (${metricDictionary.aliasesJson} = '[]'::jsonb)`,
      });
    this.seedChecked = true;
  }

  private async resolveProduct(category: string): Promise<ProductRefs> {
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
        .map((segment) => segment.trim())
        .filter(Boolean);
      const conditions = segments.length
        ? segments.map((segment) => like(geoBrands.name, `%${segment}%`))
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
    rows: { productId: string | null; name: string | null }[],
  ): ProductRefs {
    return {
      ids: rows
        .map((row) => row.productId)
        .filter((id): id is string => !!id),
      names: rows.map((row) => toText(row.name)).filter(Boolean),
    };
  }

  private metricCondition(
    table: { productId: AnyPgColumn; statDate: AnyPgColumn },
    productIds: string[],
    range: MonthRange,
  ) {
    return and(
      inArray(table.productId, productIds),
      gte(table.statDate, range.start),
      lte(table.statDate, range.end),
    );
  }

  private async buildExamples(
    category: string,
    range: MonthRange,
    monthLabel: string,
  ): Promise<Map<string, MetricDicExample>> {
    const product = await this.resolveProduct(category);
    const results = new Map<string, MetricDicExample>();
    if (!product.ids.length) return results;

    const rateWhere = this.metricCondition(geoMentionRate, product.ids, range);
    const recommendWhere = this.metricCondition(
      geoRecommendationRateDaily,
      product.ids,
      range,
    );
    const rankWhere = this.metricCondition(
      geoConditionalRankDaily,
      product.ids,
      range,
    );
    const top3Where = this.metricCondition(geoTop3CoverageDaily, product.ids, range);
    const firstWhere = this.metricCondition(
      geoFirstRankCoverageDaily,
      product.ids,
      range,
    );
    const winWhere = this.metricCondition(
      geoRecommendationWinRateDaily,
      product.ids,
      range,
    );
    const attitudeWhere = this.metricCondition(
      geoProductAttitudeDaily,
      product.ids,
      range,
    );
    const opportunityWhere = this.metricCondition(
      geoOpportunityDaily,
      product.ids,
      range,
    );
    const gapWhere = and(
      inArray(geoCompetitorMentionGapDaily.primaryProductId, product.ids),
      gte(geoCompetitorMentionGapDaily.statDate, range.start),
      lte(geoCompetitorMentionGapDaily.statDate, range.end),
    )!;
    const voiceWhere = and(
      gte(geoVoiceShareDaily.statDate, range.start),
      lte(geoVoiceShareDaily.statDate, range.end),
    )!;
    const platformTotalWhere = and(
      gte(geoPlatformCoverageDaily.statDate, range.start),
      lte(geoPlatformCoverageDaily.statDate, range.end),
    )!;

    const [rateRows, platformTotalRows, coveredPlatformRows, recommendRows, rankRows, top3Rows,
      firstRows, winRows, attitudeRows, gapRows, voiceRows, opportunityRows,
    ] = await Promise.all([
      this.db
        .select({
          mention: intSum(geoMentionRate.mentionCount),
          valid: intSum(geoMentionRate.validAnswerCount),
          promptTotal: sql<number>`count(distinct ${geoMentionRate.promptId})::int`,
          promptMentioned: sql<number>`count(distinct case when coalesce(${geoMentionRate.mentionCount}, 0) > 0 then ${geoMentionRate.promptId} end)::int`,
        })
        .from(geoMentionRate)
        .where(rateWhere),
      this.db
        .select({ platform: geoPlatformCoverageDaily.platform })
        .from(geoPlatformCoverageDaily)
        .where(platformTotalWhere)
        .groupBy(geoPlatformCoverageDaily.platform),
      this.db
        .select({ platform: geoPlatformCoverageDaily.platform })
        .from(geoPlatformCoverageDaily)
        .where(
          and(
            inArray(geoPlatformCoverageDaily.productId, product.ids),
            gte(geoPlatformCoverageDaily.statDate, range.start),
            lte(geoPlatformCoverageDaily.statDate, range.end),
            sql`coalesce(${geoPlatformCoverageDaily.mentionedRunCount}, 0) > 0`,
          ),
        )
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
          productName: geoCompetitorMentionGapDaily.productName,
          mention: intSum(geoCompetitorMentionGapDaily.mentionCount),
          valid: intSum(geoCompetitorMentionGapDaily.validAnswerCount),
        })
        .from(geoCompetitorMentionGapDaily)
        .where(gapWhere)
        .groupBy(geoCompetitorMentionGapDaily.productName),
      this.db
        .select({
          productName: geoVoiceShareDaily.productName,
          mention: intSum(geoVoiceShareDaily.mentionCount),
        })
        .from(geoVoiceShareDaily)
        .where(voiceWhere)
        .groupBy(geoVoiceShareDaily.productName),
      this.db
        .select({
          concernName: geoOpportunityDaily.concernName,
          platform: geoOpportunityDaily.platform,
          opportunity: intSum(geoOpportunityDaily.opportunityCount),
          valid: intSum(geoOpportunityDaily.validAnswerCount),
        })
        .from(geoOpportunityDaily)
        .where(opportunityWhere)
        .groupBy(geoOpportunityDaily.concernName, geoOpportunityDaily.platform)
        .orderBy(sql`coalesce(sum(${geoOpportunityDaily.opportunityCount}), 0) desc`)
        .limit(1),
    ]);

    const validTotal = rateRows[0]?.valid ?? 0;
    const mentionNumerator = rateRows[0]?.mention ?? 0;
    const brandMentionRate = percent(mentionNumerator, validTotal);

    if (validTotal <= 0) return results;

    results.set('brand_mention_rate', {
      text: `${monthLabel}，${category}在${validTotal}条可评估回答中被提到${mentionNumerator}次，品牌提及率为${percentText(brandMentionRate)}。`,
      available: true,
    });

    const promptTotal = rateRows[0]?.promptTotal ?? 0;
    const promptMentioned = rateRows[0]?.promptMentioned ?? 0;
    if (promptTotal > 0) {
      results.set('question_coverage', {
        text: `${monthLabel}，${category}监测的${promptTotal}道问题中，${promptMentioned}道至少有一次提到品牌，问题覆盖率为${percentText(percent(promptMentioned, promptTotal))}。`,
        available: true,
      });
    }

    const totalPlatforms = platformTotalRows.length;
    const coveredPlatforms = coveredPlatformRows.length;
    if (totalPlatforms > 0) {
      results.set('platform_coverage', {
        text: `${monthLabel}，${category}在有有效样本的${totalPlatforms}个平台中被${coveredPlatforms}个平台提及，跨平台覆盖度为${percentText(percent(coveredPlatforms, totalPlatforms))}。`,
        available: true,
      });
    }

    const recommendNumerator = recommendRows[0]?.recommended ?? 0;
    const recommendDenominator = recommendRows[0]?.valid ?? 0;
    if (recommendDenominator > 0) {
      results.set('explicit_recommendation_rate', {
        text: `${monthLabel}，${category}在${recommendDenominator}条可判断回答中被明确推荐${recommendNumerator}次，明确推荐率为${percentText(percent(recommendNumerator, recommendDenominator))}。`,
        available: true,
      });
    }

    const rankSum = rankRows[0]?.rankSum ?? 0;
    const rankedCount = rankRows[0]?.ranked ?? 0;
    if (rankedCount > 0) {
      results.set('conditional_average_rank', {
        text: `${monthLabel}，${category}在${rankedCount}条有明确推荐名次的回答中平均排名为第${roundTo1(rankSum / rankedCount)}名。`,
        available: true,
      });
    }

    const top3Numerator = top3Rows[0]?.top3 ?? 0;
    const top3Denominator = top3Rows[0]?.valid ?? 0;
    if (top3Denominator > 0) {
      results.set('top3_recommendation_coverage', {
        text: `${monthLabel}，${category}在${top3Denominator}条可判断回答中有${top3Numerator}条把品牌排进推荐前三，Top-3推荐覆盖率为${percentText(percent(top3Numerator, top3Denominator))}。`,
        available: true,
      });
    }

    const firstNumerator = firstRows[0]?.first ?? 0;
    const firstDenominator = firstRows[0]?.valid ?? 0;
    if (firstDenominator > 0) {
      results.set('first_rank_coverage', {
        text: `${monthLabel}，${category}在${firstDenominator}条可判断回答中有${firstNumerator}条把品牌排在推荐第一，首位推荐覆盖率为${percentText(percent(firstNumerator, firstDenominator))}。`,
        available: true,
      });
    }

    const gapCandidates = gapRows
      .filter((row) => (row.productName ?? '') !== '')
      .map((row) => ({
        name: row.productName ?? '',
        rate: percent(row.mention, row.valid),
      }));
    if (gapCandidates.length) {
      const strongest = gapCandidates.reduce((best, current) =>
        current.rate > best.rate ? current : best,
      );
      const gap = roundTo1(brandMentionRate - strongest.rate);
      results.set('competitor_mention_gap', {
        text: `${monthLabel}，${category}品牌提及率为${percentText(brandMentionRate)}，提及率最高竞品${strongest.name}为${percentText(strongest.rate)}，竞品提及率差为${percentText(gap)}（正数表示我方领先，负数表示我方落后）。`,
        available: true,
      });
    }

    const voiceTotal = voiceRows.reduce(
      (sum: number, row) => sum + row.mention,
      0,
    );
    const ownNameSet = new Set(product.names);
    const ownVoice = voiceRows
      .filter((row) => ownNameSet.has(row.productName ?? ''))
      .reduce((sum: number, row) => sum + row.mention, 0);
    if (voiceTotal > 0) {
      results.set('monitored_brand_voice_share', {
        text: `${monthLabel}，当前业务组全部监测产品共${voiceTotal}个“回答—产品”提及对，${category}占${ownVoice}个，监测品牌声量份额为${percentText(percent(ownVoice, voiceTotal))}（一条回答同时提到多个产品时，每个被提到的产品分别计1个提及对，分母相应增加）。`,
        available: true,
      });
    }

    const winNumerator = winRows[0]?.win ?? 0;
    const winDenominator = winRows[0]?.comparable ?? 0;
    if (winDenominator > 0) {
      results.set('recommendation_win_rate', {
        text: `${monthLabel}，${category}与竞品可比较推荐名次共${winDenominator}次，其中我方领先${winNumerator}次，推荐对比胜率为${percentText(percent(winNumerator, winDenominator))}。`,
        available: true,
      });
    }

    const citationStats = await this.citationStatsService.compute(
      category,
      range.start,
      range.end,
    );
    if (citationStats.citationTotal > 0 && citationStats.items.length) {
      const topSource = citationStats.items[0];
      results.set('citation_source_distribution', {
        text: `${monthLabel}，${category}的AI回答共引用${citationStats.citationTotal}个去重“回答—URL”引用对，最常引用的来源是${topSource.label}（${topSource.count}次，${percentText(topSource.share)}），四大AI平台合并统计、不按平台分组。`,
        available: true,
      });
    }

    const evaluable = attitudeRows[0]?.evaluable ?? 0;
    if (evaluable > 0) {
      const positive = attitudeRows[0]?.positive ?? 0;
      const neutral = attitudeRows[0]?.neutral ?? 0;
      const negative = attitudeRows[0]?.negative ?? 0;
      const mixed = attitudeRows[0]?.mixed ?? 0;
      results.set('brand_attitude_distribution', {
        text: `${monthLabel}，${category}可评价态度回答共${evaluable}条：正向${positive}条（${percentText(percent(positive, evaluable))}）、中性${neutral}条、负向${negative}条、混合${mixed}条。正向指对产品有明确肯定、推荐或优势评价；中性指只做客观介绍；负向指明确指出缺点或不推荐；混合指同时表达明显优势和限制。`,
        available: true,
      });
    }

    const topOpportunity = opportunityRows[0];
    if (topOpportunity) {
      const totalOpportunity = await this.db
        .select({
          total: intSum(geoOpportunityDaily.opportunityCount),
        })
        .from(geoOpportunityDaily)
        .where(opportunityWhere);
      const opportunityCount = totalOpportunity[0]?.total ?? 0;
      if (opportunityCount > 0) {
        results.set('uncovered_opportunity_list', {
          text: `${monthLabel}，共识别出${opportunityCount}条竞品被推荐而我方缺席的机会点，最集中的是「${toText(topOpportunity.concernName)}」（${toPlatformLabel(toText(topOpportunity.platform))}）。`,
          available: true,
        });
      }
    }

    return results;
  }
}
