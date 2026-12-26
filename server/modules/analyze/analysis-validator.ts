import type {
  GeoAiAnswerAssessmentRow,
  GeoAnalysis,
  GeoAnalyzeMetric,
  GeoCompetitorInsight,
  GeoCoreJudgment,
  GeoFacts,
  GeoIssue,
  GeoMechanismRow,
  GeoQuoteCandidate,
  GeoMetricKey,
  GeoPhase,
  GeoRiskRow,
  GeoSourceMatrixRow,
} from '@shared/api.interface';

/** 非百分比指标：conditionalAvgRank 为排名均值，三项分布类为描述值 */
const NON_PERCENT_KEYS: readonly GeoMetricKey[] = [
  'conditionalAvgRank',
  'sourceDistribution',
  'attitudeDistribution',
  'opportunityList',
];

const PERCENT_PATTERN = '(\\d+(?:\\.\\d+)?)%';

const PERCENT_REGEXP = new RegExp(PERCENT_PATTERN, 'g');

const NUMBER_REGEXP = /\d+(?:\.\d+)?/g;

const PHASE_ORDER: readonly string[] = [
  '第一阶段：立即行动',
  '第二阶段：系统建设',
  '第三阶段：规模化与复测',
];

const MECHANISM_ORDER: readonly string[] = [
  '数据与口径复核机制',
  '内容与信源运营机制',
  '医学与合规审核机制',
];

const ISSUE_PRIORITIES: readonly string[] = ['P0', 'P1', 'P2'];
const ISSUE_TIMELINES: readonly string[] = ['立即', '30天内', '90天内'];

/** 范文模板禁止的字段标签句式，问题卡各文本字段中不得出现 */
const FORBIDDEN_ISSUE_LABELS: readonly string[] = [
  '数据依据：',
  '数据依据:',
  '业务影响：',
  '业务影响:',
  '建议动作：',
  '建议动作:',
  '处理时限：',
  '处理时限:',
  '原始回答证据',
];

/** 剥离 markdown 语法符号（标题/加粗/表格竖线/分隔线/行内代码/链接/引用），保留正文文字。
 * 候选回答注入 payload 前先剥语法，模型所见与校验比对基准同为纯文本，避免逐字摘录被语法符号卡死。 */
export function stripMarkdownSyntax(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gmu, '')
    .replace(/^\s{0,3}>\s?/gmu, '')
    .replace(/^\s{0,3}[-*_]{3,}\s*$/gmu, '')
    .replace(/(\*\*|__|`)/gu, '')
    .replace(/\|/gu, ' ');
}

const MATCH_KEEP_PATTERN = /[\p{L}\p{N}]/u;

/**
 * 把高亮片段对齐回 detail 的实际原文：忽略空白与标点差异，
 * 命中时返回 detail 中的原样片段，保证渲染层高亮可精确替换。
 */
const alignHighlightToDetail = (
  detail: string,
  fragment: string,
): string | null => {
  if (detail.includes(fragment)) {
    return fragment;
  }
  let normalizedDetail = '';
  const indexMap: number[] = [];
  for (let index = 0; index < detail.length; index += 1) {
    const char = detail[index];
    if (MATCH_KEEP_PATTERN.test(char)) {
      normalizedDetail += char;
      indexMap.push(index);
    }
  }
  let normalizedFragment = '';
  for (const char of fragment) {
    if (MATCH_KEEP_PATTERN.test(char)) {
      normalizedFragment += char;
    }
  }
  if (!normalizedFragment.length) {
    return null;
  }
  const startIndex = normalizedDetail.indexOf(normalizedFragment);
  if (startIndex < 0) {
    return null;
  }
  const start = indexMap[startIndex];
  const end = indexMap[startIndex + normalizedFragment.length - 1];
  return detail.slice(start, end + 1);
};

/** 把摘录片段对齐回候选回答原文：忽略空白与标点差异，命中时返回原样片段 */
const alignQuoteToAnswer = (
  answer: string,
  segment: string,
): string | null => {
  if (answer.includes(segment)) {
    return segment;
  }
  let normalizedSegment = '';
  for (const char of segment) {
    if (MATCH_KEEP_PATTERN.test(char)) {
      normalizedSegment += char;
    }
  }
  if (!normalizedSegment.length) {
    return null;
  }
  let normalizedAnswer = '';
  const indexMap: number[] = [];
  for (let index = 0; index < answer.length; index += 1) {
    const char = answer[index];
    if (MATCH_KEEP_PATTERN.test(char)) {
      normalizedAnswer += char;
      indexMap.push(index);
    }
  }
  const startIndex = normalizedAnswer.indexOf(normalizedSegment);
  if (startIndex < 0) {
    return null;
  }
  const start = indexMap[startIndex];
  const end = indexMap[startIndex + normalizedSegment.length - 1];
  return answer.slice(start, end + 1);
};

const isFilled = (value: string): boolean =>
  typeof value === 'string' && value.trim().length > 0;

const inRange = (length: number, min: number, max: number): boolean =>
  length >= min && length <= max;

const allFilled = (values: string[]): boolean =>
  values.every((value: string) => isFilled(value));

const roundTo1 = (value: number): number => Math.round(value * 10) / 10;

/** 收集 facts 中所有百分比数值（统一四舍五入到 1 位小数） */
const collectFactsPercents = (facts: GeoFacts): Set<number> => {
  const values = new Set<number>();
  const add = (value: number): void => {
    if (Number.isFinite(value)) values.add(roundTo1(value));
  };
  const addText = (text: string): void => {
    const matches = text.match(PERCENT_REGEXP) ?? [];
    for (const raw of matches) {
      const numeric = Number(raw.slice(0, -1));
      if (Number.isFinite(numeric)) add(numeric);
    }
  };

  facts.metrics.forEach((metric: GeoAnalyzeMetric) => {
    if (NON_PERCENT_KEYS.includes(metric.key)) return;
    if (metric.numerator === null || metric.denominator === null) return;
    if (metric.denominator <= 0) return;
    add((metric.numerator / metric.denominator) * 100);
  });

  facts.competitors.forEach((row) => {
    add(row.brandMentionRate);
    add(row.voiceShare);
    add(row.recommendRate);
    add(row.top3CoverageRate);
    add(row.concernCoverageRate);
    add(row.positiveAttitudeRate);
  });

  facts.sourceDistribution.forEach((item) => add(item.share));

  const rates = facts.attitudeDistribution.rates;
  add(rates.positive);
  add(rates.neutral);
  add(rates.negative);
  add(rates.mixed);

  // 指标 valueText / note 中出现的百分比同样视为可以得到 fact 支撑的数值
  addText(JSON.stringify(facts));

  return values;
};

/** 收集 facts 全交文本中出现的所有数值，作为推断结论的合法数据锚点 */
const collectFactsNumbers = (facts: GeoFacts): Set<number> => {
  const values = new Set<number>();
  const matches = JSON.stringify(facts).match(NUMBER_REGEXP) ?? [];
  for (const raw of matches) {
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) values.add(roundTo1(numeric));
  }
  return values;
};

/** 在 facts 百分比基础上补充模型常见的派生值：两项/三项相加、相减、补数（其余占比） */
const expandAllowedPercents = (values: Set<number>): Set<number> => {
  const result = new Set(values);
  const add = (value: number): void => {
    if (Number.isFinite(value)) result.add(roundTo1(value));
  };
  add(100);
  const base = [...values].filter(
    (value: number) => value >= 0 && value <= 100,
  );
  for (let i = 0; i < base.length; i += 1) {
    for (let j = i + 1; j < base.length; j += 1) {
      add(base[i] + base[j]);
      add(Math.abs(base[i] - base[j]));
      add(100 - (base[i] + base[j]));
      for (let k = j + 1; k < base.length; k += 1) {
        add(base[i] + base[j] + base[k]);
        add(100 - (base[i] + base[j] + base[k]));
      }
    }
  }
  return result;
};

/** 数据依据/问题分析正文类字段：其中出现的所有百分比（含整数）必须能追溯到 facts */
const collectEvidenceText = (analysis: GeoAnalysis): string =>
  [
    ...analysis.coreJudgments.map((item: GeoCoreJudgment) => item.dataBasis),
    ...analysis.issues.map((item: GeoIssue) => item.detail ?? ''),
  ].join('\n');

const checkNumbers = (
  facts: GeoFacts,
  analysis: GeoAnalysis,
): string | null => {
  const allowed = expandAllowedPercents(collectFactsPercents(facts));

  const evidenceText = collectEvidenceText(analysis);
  const evidencePattern = new RegExp(PERCENT_PATTERN, 'g');
  let evidenceMatch = evidencePattern.exec(evidenceText);
  while (evidenceMatch) {
    const raw = evidenceMatch[0];
    const numeric = Number(raw.slice(0, -1));
    if (Number.isFinite(numeric) && !allowed.has(roundTo1(numeric))) {
      const from = Math.max(0, evidenceMatch.index - 40);
      const to = evidenceMatch.index + raw.length + 40;
      const context = evidenceText.slice(from, to).replace(/\s+/gu, ' ');
      return `数据依据字段中的百分比 ${raw} 无法在 facts 指标数值中找到对应项（上下文：${context}）`;
    }
    evidenceMatch = evidencePattern.exec(evidenceText);
  }

  // 其余文本仅校验带小数的百分比：真实引用的指标均保留 1 位小数，
  // 整数十位百分比多为修辞表达，不作为硬校验对象；
  // 摘录是平台原始回答，其中百分比不校验
  const remaining = {
    ...analysis,
    coreJudgments: [],
    issues: analysis.issues.map((item: GeoIssue) => ({
      summary: item.summary,
      harms: item.harms,
      action: item.action,
    })),
  };
  const remainingText = JSON.stringify(remaining);
  const remainingPattern = new RegExp(PERCENT_PATTERN, 'g');
  let remainingMatch = remainingPattern.exec(remainingText);
  while (remainingMatch) {
    const raw = remainingMatch[0];
    const matchIndex = remainingMatch.index;
    remainingMatch = remainingPattern.exec(remainingText);
    if (!raw.includes('.')) continue;
    const numeric = Number(raw.slice(0, -1));
    if (!Number.isFinite(numeric)) continue;
    if (!allowed.has(roundTo1(numeric))) {
      const from = Math.max(0, matchIndex - 40);
      const to = matchIndex + raw.length + 40;
      const context = remainingText.slice(from, to).replace(/\s+/gu, ' ');
      return `分析文本中的百分比 ${raw} 无法在 facts 指标数值中找到对应项（上下文：${context}）`;
    }
  }
  return null;
};

const checkCoreJudgments = (items: GeoCoreJudgment[]): string | null => {
  if (!inRange(items.length, 3, 5)) {
    return `coreJudgments 需为 3-5 条，实际 ${items.length} 条`;
  }
  for (const [index, item] of items.entries()) {
    const fields = [item.conclusion, item.dataBasis, item.businessImpact, item.action];
    if (!allFilled(fields)) {
      return `coreJudgments 第 ${index + 1} 条存在空字段`;
    }
  }
  return null;
};

const checkIssues = (
  items: GeoIssue[],
  quoteCandidates: GeoQuoteCandidate[],
): string | null => {
  if (!inRange(items.length, 3, 5)) {
    return `issues 需为 3-5 个，实际 ${items.length} 个`;
  }
  const candidateById = new Map(
    quoteCandidates.map((candidate: GeoQuoteCandidate) => [
      candidate.answerId,
      candidate,
    ]),
  );
  const globalUsage = new Map<string, number>();
  for (const [index, item] of items.entries()) {
    const label = `issues 第 ${index + 1} 个`;
    if (!ISSUE_PRIORITIES.includes(item.priority)) {
      return `${label} priority 非法：${String(item.priority)}`;
    }
    if (!isFilled(item.title)) {
      return `${label} title 为空`;
    }
    if (!isFilled(item.summary)) {
      return `${label} summary 为空`;
    }
    if (!isFilled(item.detail)) {
      return `${label} detail 为空`;
    }
    if (item.detail.length < 120 || item.detail.length > 320) {
      return `${label} detail 需为约 150-230 字（当前 ${item.detail.length} 字）`;
    }
    const highlights = item.highlights ?? [];
    if (!inRange(highlights.length, 1, 6)) {
      return `${label} highlights 需为 1-6 条`;
    }
    const alignedHighlights: string[] = [];
    for (const fragment of highlights) {
      if (!isFilled(fragment)) {
        return `${label} highlights 存在空片段`;
      }
      const alignedFragment = alignHighlightToDetail(item.detail, fragment);
      if (alignedFragment) {
        alignedHighlights.push(alignedFragment);
      }
    }
    if (!alignedHighlights.length) {
      return `${label} highlights 全部片段未命中 detail 原文`;
    }
    item.highlights = alignedHighlights;
    const quotes = item.quotes ?? [];
    if (quotes.length > 2) {
      return `${label} quotes 最多 2 条`;
    }
    const usedInIssue = new Set<string>();
    for (const quote of quotes) {
      const candidate = candidateById.get(quote.answerId);
      if (!candidate) {
        continue;
      }
      if (!isFilled(quote.text)) {
        continue;
      }
      const segments = quote.text
        .split(/……|…|\.\.\./u)
        .map((segment: string) => segment.trim())
        .filter((segment: string) => segment.length >= 6);
      if (!segments.length) {
        continue;
      }
      const alignedSegments: string[] = [];
      for (const segment of segments) {
        const aligned = alignQuoteToAnswer(candidate.answer, segment);
        if (aligned) {
          alignedSegments.push(aligned);
        }
      }
      if (!alignedSegments.length) {
        continue;
      }
      quote.text = alignedSegments.join('……');
      if (candidate.platform) {
        quote.platform = candidate.platform;
      }
      if (!isFilled(quote.source)) {
        return `${label} 摘录 source 证据说明为空`;
      }
      for (const forbidden of FORBIDDEN_ISSUE_LABELS) {
        if (quote.source.includes(forbidden)) {
          return `${label} 摘录 source 含禁用标签句式：${forbidden}`;
        }
      }
      if (usedInIssue.has(quote.answerId)) {
        return `${label} 同一张问题卡重复引用了同一条回答`;
      }
      usedInIssue.add(quote.answerId);
      globalUsage.set(
        quote.answerId,
        (globalUsage.get(quote.answerId) ?? 0) + 1,
      );
    }
    const harms = item.harms ?? [];
    if (harms.length !== 3) {
      return `${label} harms 需为恰好 3 条（影响一/二/三），实际 ${harms.length} 条`;
    }
    if (!allFilled(harms)) {
      return `${label} harms 存在空条目`;
    }
    const labelFreeTexts: string[] = [
      item.summary ?? '',
      item.detail ?? '',
      ...harms,
    ];
    for (const step of item.action?.steps ?? []) {
      labelFreeTexts.push(step);
    }
    for (const fragment of labelFreeTexts) {
      for (const forbidden of FORBIDDEN_ISSUE_LABELS) {
        if (fragment.includes(forbidden)) {
          return `${label} 文本含禁用标签句式「${forbidden}」，范文模板禁用字段标签`;
        }
      }
    }
    const action = item.action;
    if (!action || !ISSUE_TIMELINES.includes(action.when)) {
      return `${label} action.when 非法`;
    }
    if (!action.steps || action.steps.length !== 3) {
      return `${label} action.steps 需为 3 条`;
    }
    if (!allFilled(action.steps)) {
      return `${label} action.steps 存在空条目`;
    }
  }
  for (const [answerId, count] of globalUsage.entries()) {
    if (count > 2) {
      return `回答 ${answerId} 被 ${count} 张问题卡重复引用，最多允许 2 张`;
    }
  }
  return null;
};

const checkSourceMatrix = (items: GeoSourceMatrixRow[]): string | null => {
  if (!inRange(items.length, 5, 7)) {
    return `sourceMatrix 需为 5-7 行，实际 ${items.length} 行`;
  }
  for (const [index, item] of items.entries()) {
    if (!['高', '中', '低'].includes(item.level)) {
      return `sourceMatrix 第 ${index + 1} 行 level 非法：${String(item.level)}`;
    }
    if (!allFilled([item.layer, item.current, item.quality])) {
      return `sourceMatrix 第 ${index + 1} 行存在空字段`;
    }
  }
  return null;
};

const checkAssessment = (
  items: GeoAiAnswerAssessmentRow[],
  facts: GeoFacts,
): string | null => {
  if (!inRange(items.length, 4, 6)) {
    return `aiAnswerAssessment 需为 4-6 行，实际 ${items.length} 行`;
  }
  const allowedNumbers = collectFactsNumbers(facts);
  for (const [index, item] of items.entries()) {
    const fields = [
      item.intentType,
      item.sampleQuestion,
      item.assessedAnswer,
      item.risk,
    ];
    if (!allFilled(fields)) {
      return `aiAnswerAssessment 第 ${index + 1} 行存在空字段`;
    }
    const numberMatches = item.assessedAnswer.match(NUMBER_REGEXP) ?? [];
    const anchored = numberMatches.some((raw) => {
      const numeric = Number(raw);
      return (
        Number.isFinite(numeric) && allowedNumbers.has(roundTo1(numeric))
      );
    });
    if (!anchored) {
      return `aiAnswerAssessment 第 ${index + 1} 行 assessedAnswer 必须引用输入 facts 中的真实数值作为推断依据，禁止无数据支撑的臆断`;
    }
  }
  return null;
};

const checkPhases = (items: GeoPhase[]): string | null => {
  if (items.length !== 3) {
    return `phases 需恰好 3 个，实际 ${items.length} 个`;
  }
  for (const [index, item] of items.entries()) {
    if (item.phase !== PHASE_ORDER[index]) {
      return `phases 第 ${index + 1} 个阶段名应为「${PHASE_ORDER[index]}」，实际「${String(item.phase)}」`;
    }
    if (!allFilled([item.window, item.goal, item.metrics])) {
      return `phases 第 ${index + 1} 个存在空字段`;
    }
    if (!inRange(item.actions.length, 3, 5)) {
      return `phases 第 ${index + 1} 个 actions 需为 3-5 条`;
    }
    if (!allFilled(item.actions)) {
      return `phases 第 ${index + 1} 个 actions 存在空条目`;
    }
  }
  return null;
};

const checkRisks = (items: GeoRiskRow[]): string | null => {
  if (items.length !== 6) {
    return `risks 需恰好 6 个，实际 ${items.length} 个`;
  }
  for (const [index, item] of items.entries()) {
    if (!allFilled([item.name, item.description, item.control])) {
      return `risks 第 ${index + 1} 个存在空字段`;
    }
  }
  return null;
};

const checkMechanisms = (items: GeoMechanismRow[]): string | null => {
  if (items.length !== 3) {
    return `mechanisms 需恰好 3 个，实际 ${items.length} 个`;
  }
  for (const [index, item] of items.entries()) {
    if (item.name !== MECHANISM_ORDER[index]) {
      return `mechanisms 第 ${index + 1} 个机制名应为「${MECHANISM_ORDER[index]}」，实际「${String(item.name)}」`;
    }
    if (!isFilled(item.description)) {
      return `mechanisms 第 ${index + 1} 个 description 为空`;
    }
  }
  return null;
};

const checkCompetitorInsights = (
  facts: GeoFacts,
  analysis: GeoAnalysis,
): string | null => {
  const allowedNames = new Set(
    facts.competitors
      .filter((row) => row.own === false)
      .map((row) => row.name),
  );
  const expectedCount = Math.min(6, allowedNames.size);
  const kept: GeoCompetitorInsight[] = [];
  for (const item of analysis.competitorInsights) {
    if (!allowedNames.has(item.competitor)) continue;
    const fields = [
      item.company,
      item.typeInfo,
      item.contentThickness,
      item.weaknessOpportunity,
    ];
    if (!allFilled(fields)) continue;
    if (kept.some((entry) => entry.competitor === item.competitor)) continue;
    kept.push(item);
  }
  analysis.competitorInsights = kept.slice(0, expectedCount);
  if (expectedCount > 0 && !analysis.competitorInsights.length) {
    return 'competitorInsights 未覆盖任何同组竞品';
  }
  return null;
};

/** 校验 03/04 章节开篇分析：结构 + 数据锚定。返回 null 表示通过 */
export function validateSectionIntros(
  facts: GeoFacts,
  metricPanoramaIntro: string,
  geoDiagnosisIntro: string[],
): string | null {
  if (!isFilled(metricPanoramaIntro)) {
    return 'metricPanoramaIntro 不能为空';
  }
  if (!inRange(metricPanoramaIntro.length, 150, 320)) {
    return `metricPanoramaIntro 需约 180-260 字，实际 ${metricPanoramaIntro.length} 字`;
  }
  if (geoDiagnosisIntro.length !== 2) {
    return `geoDiagnosisIntro 需恰好 2 段，实际 ${geoDiagnosisIntro.length} 段`;
  }
  if (!allFilled(geoDiagnosisIntro)) {
    return 'geoDiagnosisIntro 存在空段落';
  }
  const totalLength = geoDiagnosisIntro.reduce(
    (sum: number, para: string): number => sum + para.length,
    0,
  );
  if (!inRange(totalLength, 200, 480)) {
    return `geoDiagnosisIntro 两段需合计约 250-350 字，实际 ${totalLength} 字`;
  }
  const allowedNumbers = collectFactsNumbers(facts);
  const checkAnchored = (label: string, content: string): string | null => {
    const matches = content.match(NUMBER_REGEXP) ?? [];
    const anchored = matches.some((raw: string): boolean => {
      const numeric = Number(raw);
      return Number.isFinite(numeric) && allowedNumbers.has(roundTo1(numeric));
    });
    return anchored
      ? null
      : `${label} 必须引用输入 facts 中的真实数值，禁止无数据支撑的臆断`;
  };
  return (
    checkAnchored('metricPanoramaIntro', metricPanoramaIntro) ??
    checkAnchored('geoDiagnosisIntro', geoDiagnosisIntro.join('\n'))
  );
}

/**
 * 校验 AI 返回的分析结构。返回 null 表示通过，否则返回错误描述。
 */
export function validateAnalysis(
  facts: GeoFacts,
  analysis: GeoAnalysis,
  quoteCandidates: GeoQuoteCandidate[],
): string | null {
  return (
    checkCoreJudgments(analysis.coreJudgments) ??
    checkIssues(analysis.issues, quoteCandidates) ??
    checkSourceMatrix(analysis.sourceMatrix) ??
    checkAssessment(analysis.aiAnswerAssessment, facts) ??
    checkCompetitorInsights(facts, analysis) ??
    (isFilled(analysis.positioningConclusion)
      ? null
      : 'positioningConclusion 不能为空') ??
    checkPhases(analysis.phases) ??
    checkRisks(analysis.risks) ??
    checkMechanisms(analysis.mechanisms) ??
    validateSectionIntros(
      facts,
      analysis.metricPanoramaIntro ?? '',
      analysis.geoDiagnosisIntro ?? [],
    ) ??
    checkNumbers(facts, analysis)
  );
}
