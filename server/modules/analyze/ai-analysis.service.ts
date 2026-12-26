import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import type {
  GeoAiAnswerAssessmentRow,
  GeoAnalysis,
  GeoAnalyzeMetric,
  GeoCompetitorInsight,
  GeoCoreJudgment,
  GeoFacts,
  GeoIssue,
  GeoIssuePriority,
  GeoIssueQuote,
  GeoIssueTimeline,
  GeoQuoteCandidate,
  GeoMechanismName,
  GeoMechanismRow,
  GeoPhase,
  GeoPhaseName,
  GeoRiskRow,
  GeoSourceMatrixRow,
} from '@shared/api.interface';

const DIAGNOSTIC_INSTANCE_ID = 'geo_report_diagnostic_analysis_1';
const STRATEGY_INSTANCE_ID = 'geo_report_strategy_analysis_1';
const INTRO_INSTANCE_ID = 'geo_report_section_intro_1';
const ACTION_KEY = 'textToJson';

const PHASE_NAMES: readonly GeoPhaseName[] = [
  '第一阶段：立即行动',
  '第二阶段：系统建设',
  '第三阶段：规模化与复测',
];

const MECHANISM_NAMES: readonly GeoMechanismName[] = [
  '数据与口径复核机制',
  '内容与信源运营机制',
  '医学与合规审核机制',
];

const PRIORITIES: readonly GeoIssuePriority[] = ['P0', 'P1', 'P2'];
const TIMELINES: readonly GeoIssueTimeline[] = ['立即', '30天内', '90天内'];
const LEVELS: Array<'高' | '中' | '低'> = ['高', '中', '低'];

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

const asText = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

const asTextArray = (value: unknown): string[] =>
  asArray(value)
    .map((item: unknown) => asText(item))
    .filter((item: string) => item !== '');

const pickOption = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T => {
  const text = asText(value);
  return (allowed as readonly string[]).includes(text) ? (text as T) : fallback;
};

const parseJsonObject = (value: unknown): Record<string, unknown> | null => {
  const record = asRecord(value);
  if (record) return record;
  if (typeof value === 'string') {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return null;
};

/** AI 返回体可能被包在 data / result 里，先取内层对象 */
const unwrapEnvelope = (raw: unknown): Record<string, unknown> | null => {
  const record = asRecord(raw);
  if (!record) return null;
  return (
    parseJsonObject(record.data) ?? parseJsonObject(record.result) ?? record
  );
};

const toCoreJudgment = (item: unknown): GeoCoreJudgment => {
  const record = asRecord(item);
  return {
    conclusion: asText(record?.conclusion),
    dataBasis: asText(record?.dataBasis),
    businessImpact: asText(record?.businessImpact),
    action: asText(record?.action),
  };
};

const toIssueQuote = (item: unknown): GeoIssueQuote | null => {
  const record = asRecord(item);
  if (!record) return null;
  const answerId = asText(record.answerId ?? record.answer_id);
  const quoteText = asText(record.text);
  if (!answerId || !quoteText) return null;
  return {
    answerId,
    text: quoteText,
    platform: asText(record.platform),
    source: asText(record.source),
  };
};

const toIssue = (item: unknown): GeoIssue => {
  const record = asRecord(item);
  const action = asRecord(record?.action);
  return {
    priority: pickOption(record?.priority, PRIORITIES, 'P1'),
    title: asText(record?.title),
    summary: asText(record?.summary),
    detail: asText(record?.detail),
    highlights: asTextArray(record?.highlights),
    quotes: asArray(record?.quotes)
      .map((entry: unknown) => toIssueQuote(entry))
      .filter((quote: GeoIssueQuote | null): quote is GeoIssueQuote => quote !== null),
    harms: asTextArray(record?.harms),
    action: {
      when: pickOption(action?.when, TIMELINES, '30天内'),
      steps: asTextArray(action?.steps),
    },
  };
};

const toSourceMatrixRow = (item: unknown): GeoSourceMatrixRow => {
  const record = asRecord(item);
  return {
    layer: asText(record?.layer),
    current: asText(record?.current),
    quality: asText(record?.quality),
    level: pickOption(record?.level, LEVELS, '中'),
  };
};

const toAssessmentRow = (item: unknown): GeoAiAnswerAssessmentRow => {
  const record = asRecord(item);
  return {
    intentType: asText(record?.intentType),
    sampleQuestion: asText(record?.sampleQuestion),
    assessedAnswer: asText(record?.assessedAnswer),
    risk: asText(record?.risk),
  };
};

const toCompetitorInsight = (item: unknown): GeoCompetitorInsight => {
  const record = asRecord(item);
  return {
    competitor: asText(record?.competitor),
    company: asText(record?.company),
    typeInfo: asText(record?.typeInfo),
    contentThickness: asText(record?.contentThickness),
    weaknessOpportunity: asText(record?.weaknessOpportunity),
  };
};

const toPhase = (item: unknown, index: number): GeoPhase => {
  const record = asRecord(item);
  return {
    phase: pickOption(record?.phase, PHASE_NAMES, PHASE_NAMES[index] ?? PHASE_NAMES[0]),
    window: asText(record?.window),
    goal: asText(record?.goal),
    actions: asTextArray(record?.actions),
    metrics: asText(record?.metrics),
  };
};

const toRiskRow = (item: unknown): GeoRiskRow => {
  const record = asRecord(item);
  return {
    name: asText(record?.name),
    description: asText(record?.description),
    control: asText(record?.control),
  };
};

const toMechanismRow = (item: unknown, index: number): GeoMechanismRow => {
  const record = asRecord(item);
  return {
    name: pickOption(
      record?.name,
      MECHANISM_NAMES,
      MECHANISM_NAMES[index] ?? MECHANISM_NAMES[0],
    ),
    description: asText(record?.description),
  };
};

/** 官方插件 PluginError 的 i18n key 缺失时 message 会拼成「[object Object]」，
 * 从 rawMessage 还原可读原因（如 parseJsonFailed = AI 返回内容不是合法 JSON）。 */
const describeCapabilityError = (error: unknown): string => {
  if (error instanceof Error) {
    if (error.message.includes('[object Object]')) {
      const raw = (error as { rawMessage?: unknown }).rawMessage;
      if (typeof raw === 'string' && raw) {
        const hint = raw.endsWith('parseJsonFailed')
          ? 'AI 返回内容不是合法 JSON'
          : raw;
        return `插件执行失败（${hint}）`;
      }
    }
    return error.message;
  }
  return '未知错误';
};

@Injectable()
export class AiAnalysisService {
  private readonly logger = new Logger(AiAnalysisService.name);

  constructor(
    @Inject(CapabilityService)
    private readonly capabilityService: CapabilityService,
  ) {}

  async analyze(
    facts: GeoFacts,
    quoteCandidates: GeoQuoteCandidate[],
    lastMonthPlan?: string | null,
    correction?: string | null,
  ): Promise<GeoAnalysis> {
    const text = JSON.stringify(
      this.buildPayload(facts, quoteCandidates, lastMonthPlan, correction),
    );
    this.logger.log(
      `request AI analysis: ${facts.category} ${facts.month}, payload ${text.length} chars`,
    );

    const [diagnosticRaw, strategyRaw] = await this.callCapabilities(text);
    const diagnostic = unwrapEnvelope(diagnosticRaw);
    const strategy = unwrapEnvelope(strategyRaw);
    if (!diagnostic) {
      throw new BadRequestException('AI 分析失败:诊断分析结果为空');
    }
    if (!strategy) {
      throw new BadRequestException('AI 分析失败:策略分析结果为空');
    }

    const analysis: GeoAnalysis = {
      coreJudgments: asArray(diagnostic.coreJudgments).map((item: unknown) =>
        toCoreJudgment(item),
      ),
      issues: asArray(diagnostic.issues).map((item: unknown) => toIssue(item)),
      sourceMatrix: asArray(diagnostic.sourceMatrix).map((item: unknown) =>
        toSourceMatrixRow(item),
      ),
      aiAnswerAssessment: asArray(diagnostic.aiAnswerAssessment).map(
        (item: unknown) => toAssessmentRow(item),
      ),
      metricPanoramaIntro: asText(diagnostic.metricPanoramaIntro),
      geoDiagnosisIntro: asTextArray(diagnostic.geoDiagnosisIntro),
      competitorInsights: asArray(strategy.competitorInsights).map(
        (item: unknown) => toCompetitorInsight(item),
      ),
      positioningConclusion: asText(strategy.positioningConclusion),
      phases: asArray(strategy.phases).map((item: unknown, index: number) =>
        toPhase(item, index),
      ),
      risks: asArray(strategy.risks).map((item: unknown) => toRiskRow(item)),
      mechanisms: asArray(strategy.mechanisms).map(
        (item: unknown, index: number) => toMechanismRow(item, index),
      ),
    };
    return analysis;
  }

  /** 旧缓存补全：只生成 03/04 章节开篇分析两段文字 */
  async generateIntros(facts: GeoFacts): Promise<{
    metricPanoramaIntro: string;
    geoDiagnosisIntro: string[];
  }> {
    const text = JSON.stringify(this.buildPayload(facts));
    this.logger.log(
      `request AI intros: ${facts.category} ${facts.month}, payload ${text.length} chars`,
    );
    let raw: unknown;
    try {
      raw = await this.capabilityService
        .load(INTRO_INSTANCE_ID)
        .call(ACTION_KEY, { text });
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      this.logger.error(
        `AI capability call failed: instance=${INTRO_INSTANCE_ID}, action=${ACTION_KEY}, error=${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException('AI 开篇分析失败:' + message);
    }
    const result = unwrapEnvelope(raw);
    if (!result) {
      throw new BadRequestException('AI 开篇分析失败:开篇分析结果为空');
    }
    return {
      metricPanoramaIntro: asText(result.metricPanoramaIntro),
      geoDiagnosisIntro: asTextArray(result.geoDiagnosisIntro),
    };
  }

  private async callCapabilities(text: string): Promise<unknown[]> {
    try {
      const results: unknown[] = await Promise.all([
        this.capabilityService
          .load(DIAGNOSTIC_INSTANCE_ID)
          .call(ACTION_KEY, { text }),
        this.capabilityService
          .load(STRATEGY_INSTANCE_ID)
          .call(ACTION_KEY, { text }),
      ]);
      return results;
    } catch (error) {
      const message = describeCapabilityError(error);
      this.logger.error(
        `AI capability call failed: instance=${DIAGNOSTIC_INSTANCE_ID}/${STRATEGY_INSTANCE_ID}, action=${ACTION_KEY}, error=${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException('AI 分析失败:' + message);
    }
  }

  /** 只把 AI 需要的 facts 字段拼成精简文本；候选真实回答仅供问题卡选择摘录 */
  private buildPayload(
    facts: GeoFacts,
    quoteCandidates?: GeoQuoteCandidate[],
    lastMonthPlan?: string | null,
    correction?: string | null,
  ): Record<string, unknown> {
    return {
      ...(correction
        ? {
            _retryInstruction:
              `上一轮输出未通过校验：${correction}。请重新输出完整 JSON 并修正：` +
              '数据依据与正文中的每个百分比必须逐字取自本输入的指标值/占比，或仅由输入中已有数值相加、相减（最多三项）得出，不得自行估算或凑整；' +
              '摘录必须逐字复制 quoteCandidates 原文，不改标点、不增删字。',
          }
        : {}),
      _instruction:
        '硬性数字纪律：输出文本中禁止出现任何未在本输入中出现的百分比或指标数值；' +
        '所有百分比与差值一律用 % 单位（如“-8.5%”），禁止使用 pp、PP 或“个百分点”单位；' +
        '禁止使用“约80%”“接近90%”“八成”等概略化数字表达；' +
        '引用数据时必须逐字复制输入中的数值（如“品牌提及率26.7%”）；' +
        '描述业务影响、行动建议与风险时改用定性表述（“多数”“领先”“显著低于”），不写具体数字；' +
        'aiAnswerAssessment 每条 assessedAnswer 必须先引用输入中的真实数值（指标值/占比/次数/排名）再下推断结论，' +
        'sampleQuestion 优先逐字取自 concernSamples 的真实监测问题，禁止凭空臆断。' +
        'competitorInsights 只针对输入 competitors 中 own=false 的同组竞品逐一输出（数量与清单长度一致、最多 6 个），不得补充清单外品牌；' +
        'issues 问题卡纪律：每张卡固定结构 priority/title/summary/detail/highlights/quotes/harms/action，' +
        '围绕一个核心问题展开，不只报一个指标低；' +
        'title 概括业务矛盾（如“高提及低推荐：推荐转化断层”，仅数据支持时才用此标题），' +
        'summary 一句话判断，解释标题、不重复标题；' +
        'detail 150-230 字完整自然段，先用本期真实指标说明现象、再解释对 GEO 业务意味着什么，' +
        '关键百分比/次数/样本量逐字列入 highlights，不用“数据依据：”“业务影响：”“建议动作：”等标签句式；' +
        'quotes 仅从 quoteCandidates 选原文摘录，保留完整句子、删节用……不停在半句，约 100-220 字，' +
        'platform 逐字复制，source 写证据说明（如“原始回答（提及竞品）”），无合适原文给 []，不编造；' +
        'harms 恰好 3 条且各有侧重不重复换词，不把 GEO 表现写成已发生的销量、询证或用户转化损失；' +
        'action.when 与问题紧迫性、工作量匹配（立即/30天内/90天内），不统一写“立即”，' +
        'steps 恰好 3 条：优先处理的具体问题或机会（优先引用本期未覆盖机会清单 opportunities 及真实问题）、' +
        '具体补充的信息/证据/对比内容、用哪些指标按同口径复测，具体到可安排执行；' +
        '原因未经验证写“可能与……有关”或“值得优先核查……”，不直接判定根因；' +
        '小样本 0 次胜出不能推导为完全没有竞争力；' +
        '提及与推荐分母不同时不得解释为严格转化漏斗；' +
        '“跨 4 个平台一致存在”必须有输入分平台数据支持；' +
        '原始回答作为监测证据展示，不把其中的医学表述当成已确认事实；' +
        '若输入含 lastMonthPlan（上月制定的下一步计划），分析需自然结合该计划：' +
        '检验本期数据与计划的呼应（执行进展/尚未覆盖之处），' +
        'phases 行动阶段优先衔接该计划再提出新动作，coreJudgments 与 phases 中提及计划时用一两句自然概括、不逐字复述全文。',
      category: facts.category,
      monthLabel: facts.monthLabel,
      productNames: facts.productNames,
      profile: facts.profile,
      heroMetrics: facts.heroMetrics.map((metric: GeoAnalyzeMetric) => ({
        label: metric.label,
        valueText: metric.valueText,
        numerator: metric.numerator,
        denominator: metric.denominator,
        note: metric.note,
      })),
      metrics: facts.metrics.map((metric: GeoAnalyzeMetric) => ({
        label: metric.label,
        group: metric.group,
        valueText: metric.valueText,
        numerator: metric.numerator,
        denominator: metric.denominator,
        note: metric.note,
      })),
      sourceDistribution: facts.sourceDistribution,
      attitudeDistribution: facts.attitudeDistribution,
      competitors: facts.competitors,
      opportunities: facts.opportunities,
      concernSamples: facts.concernSamples,
      ...(quoteCandidates?.length ? { quoteCandidates } : {}),
      ...(lastMonthPlan ? { lastMonthPlan } : {}),
    };
  }
}
