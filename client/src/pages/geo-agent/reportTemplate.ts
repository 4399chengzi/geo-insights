import { GEO_METRIC_KEYS, GEO_METRIC_LABELS } from '@shared/api.interface';
import { platformLabelOf, siteLabelOf } from '@shared/site-labels';
import { mergeBrandProfile } from './brand-profiles';
import { stripPpUnits } from './text-format';
import { buildReportHero, formatReportDate } from './report-profiles';
import type {
  GeoAnalysis,
  GeoAnalyzeCompetitorRow,
  GeoAnalyzeMeta,
  GeoAnalyzeMetric,
  GeoAttitudeDistribution,
  GeoAiAnswerAssessmentRow,
  GeoCompetitorInsight,
  GeoCoreJudgment,
  GeoFacts,
  GeoIssue,
  GeoIssueQuote,
  GeoMechanismRow,
  GeoMetricGroup,
  GeoMetricKey,
  GeoPhase,
  GeoRiskRow,
  GeoCitationPageDetail,
  GeoSourceDistributionItem,
  GeoSourceMatrixRow,
} from '@shared/api.interface';

const METRIC_GROUPS: GeoMetricGroup[] = [
  '品牌可见度',
  '推荐与位置',
  '竞品与声量份额',
  '来源、认知与机会',
];

const NAV_ITEMS: Array<{ href: string; label: string }> = [
  { href: '#r1', label: '01 执行摘要' },
  { href: '#r2', label: '02 品牌速览' },
  { href: '#r3', label: '03 指标全景' },
  { href: '#r4', label: '04 GEO 现状诊断' },
  { href: '#r5', label: '05 核心问题点' },
  { href: '#r6', label: '06 竞品分析' },
  { href: '#r7', label: '07 未来优化方向' },
  { href: '#r8', label: '08 风险点控制' },
  { href: '#r9', label: '09 附录' },
  { href: '#nextPlanFrame', label: '下一步计划' },
];

const MONITOR_PLATFORMS: string[] = ['DeepSeek', '豆包', '通义千问', '腾讯元宝'];

const EMPTY_FIELD = '资料待补充';
const EMPTY_NOTE = '口径说明待补充';

const CLOSING_NOTE =
  '本报告仅用于内部GEO运营决策，不构成用药建议。所有医学、疗效、安全性与合规表述必须由专业人员复核。' +
  '每个指标保留独立的数据口径和数据覆盖范围。';

/** HTML 转义：所有进入模板的文本都必须先过这里 */
export function escapeHtml(text: string): string {
  return String(text ?? '').replace(/[&<>"']/g, (char: string): string => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[char] ?? char;
  });
}

function text(value: string | null | undefined, fallback: string = EMPTY_FIELD): string {
  const clean = String(value ?? '').trim();
  return clean ? escapeHtml(clean) : fallback;
}

function percent(value: number | null | undefined): string {
  const num = Number(value);
  return Number.isFinite(num) ? `${num.toFixed(1)}%` : '—';
}

function plain(value: number | null | undefined): string {
  const num = Number(value);
  return Number.isFinite(num) ? String(num) : '—';
}

function clampWidth(value: number | null | undefined): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}



function sectionHead(index: string, title: string): string {
  return `<div class="section-title"><b>${index}</b><h2>${escapeHtml(title)}</h2></div>`;
}

/** 章节开篇分析段落：03/04 标题下的分析文字，缺失时不渲染 */
function introParagraph(content: string | null | undefined): string {
  const clean = stripPpUnits(String(content ?? '').trim());
  return clean ? `<p class="section-intro">${escapeHtml(clean)}</p>` : '';
}

function heroSection(facts: GeoFacts, meta: GeoAnalyzeMeta): string {
  const brand = text(facts.profile?.brandName, '');
  const commonName = text(facts.profile?.commonName, '');
  const periodText =
    facts.window?.start && facts.window?.end
      ? `${facts.window.start} 至 ${facts.window.end}`
      : text(facts.monthLabel, '本期');
  const fallbackSubject = brand && commonName ? `${brand}®（${commonName}）` : brand;
  return buildReportHero({
    category: facts.category,
    fallbackSubject,
    fallbackCategory: facts.profile?.productCategory ?? '',
    periodText,
    reportDate: formatReportDate(meta?.generatedAt),
  });
}

function navSection(): string {
  const links = NAV_ITEMS.map(
    (item: { href: string; label: string }): string =>
      `<a href="${item.href}">${escapeHtml(item.label)}</a>`
  ).join('');
  return `<nav class="report-nav">${links}</nav>`;
}

function kpiHtml(metric: GeoAnalyzeMetric): string {
  const hasRatio = metric.numerator !== null && metric.denominator !== null;
  const basis = hasRatio
    ? `${plain(metric.numerator)} / ${plain(metric.denominator)}`
    : text(metric.note, EMPTY_NOTE);
  const value = text(metric.valueText, '—');
  return `<div class="kpi"><strong data-count="${value}">${value}</strong>` +
    `<span>${text(metric.label, EMPTY_NOTE)}</span><small>${basis}</small></div>`;
}

const JUDGMENT_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function clauseText(value: string | undefined, fallback: string): string {
  const clause = text(value, fallback).trim();
  if (!clause) return '';
  return /[。！？；.!?;]$/u.test(clause) ? clause : `${clause}。`;
}

function judgmentHtml(judgment: GeoCoreJudgment, index: number): string {
  const numeral = JUDGMENT_NUMERALS[index - 1] ?? String(index);
  return `<p class="j-item"><b class="j-no">判断${numeral}：</b>` +
    `<b class="j-hl">${text(judgment.conclusion, '结论待补充')}</b> ` +
    `${clauseText(judgment.dataBasis, '待补充')} ` +
    `${clauseText(judgment.businessImpact, '待补充')} ` +
    `${clauseText(judgment.action, '待补充')}</p>`;
}

const SUMMARY_HIDDEN_METRIC_KEYS = new Set<GeoMetricKey>(['firstRankRate', 'voiceShare']);

function positiveAttitudeMetric(attitude: GeoAttitudeDistribution): GeoAnalyzeMetric {
  const hasData = Number(attitude?.evaluable) > 0;
  return {
    key: 'attitudeDistribution',
    label: '正向态度占比',
    group: '来源、认知与机会',
    valueText: hasData ? percent(attitude.rates?.positive) : '—',
    numerator: hasData ? Number(attitude.positive) : null,
    denominator: hasData ? Number(attitude.evaluable) : null,
    note: '分子为本期正向回答数，分母为可评估回答总数',
  };
}

function summarySection(facts: GeoFacts, analysis: GeoAnalysis): string {
  const kpis = (facts.heroMetrics || [])
    .filter((metric: GeoAnalyzeMetric): boolean => !SUMMARY_HIDDEN_METRIC_KEYS.has(metric.key))
    .map(kpiHtml)
    .concat(facts.attitudeDistribution ? [kpiHtml(positiveAttitudeMetric(facts.attitudeDistribution))] : [])
    .join('');
  const judgments = (analysis.coreJudgments || [])
    .map((judgment: GeoCoreJudgment, index: number): string => judgmentHtml(judgment, index + 1))
    .join('');
  return `<section id="r1">${sectionHead('01', '执行摘要')}` +
    `<div class="kpis">${kpis}</div>` +
    `<div class="judgments"><div class="j-head"><i aria-hidden="true"></i>核心判断</div>${judgments}</div>` +
    `</section>`;
}

function brandSection(facts: GeoFacts): string {
  const profile = mergeBrandProfile(facts.profile);
  const rows: Array<{ label: string; value: string }> = [
    { label: '产品类别', value: profile.productCategory },
    { label: '适应症或功能主治', value: profile.indication },
    { label: '用法用量', value: profile.dosage },
    { label: '生产企业', value: profile.manufacturer },
    { label: '产品特点', value: profile.features },
    { label: '公开资料来源', value: profile.sources },
  ];
  const cells = rows
    .map((row: { label: string; value: string }): string =>
      `<div><dt>${escapeHtml(row.label)}</dt><dd>${text(row.value)}</dd></div>`)
    .join('');
  return `<section id="r2">${sectionHead('02', '品牌速览')}` +
    `<div class="brand-card"><header><h3>${text(profile.brandName, '')}®</h3>` +
    `<span>${text(profile.commonName, '通用名待补充')}</span></header>` +
    `<dl>${cells}</dl>` +
    `<p class="brand-note">医学表述以说明书与批件为准</p></div></section>`;
}

function cleanMetricNote(note: string | null | undefined): string {
  return escapeHtml(note ?? '')
    .replace(/分子为/g, '')
    .replace(/分母为/g, '');
}

function metricRowHtml(metric: GeoAnalyzeMetric): string {
  const note = cleanMetricNote(metric.note) || EMPTY_NOTE;
  const label = metric.label || GEO_METRIC_LABELS[metric.key] || '指标';
  const value = text(metric.valueText, '—');
  return `<div class="metric-row"><div><b>${escapeHtml(label)}</b><small>${note}</small></div>` +
    `<strong>${value}</strong></div>`;
}

function groupCardHtml(group: GeoMetricGroup, index: number, metrics: GeoAnalyzeMetric[]): string {
  const rows = metrics.map(metricRowHtml).join('');
  return `<article class="metric-group-card"><header>` +
    `<span>${String(index + 1).padStart(2, '0')}</span><h3>${escapeHtml(group)}</h3></header>` +
    `<div class="metric-list">${rows}</div></article>`;
}

function barHtml(label: string, width: number | null | undefined, value: string): string {
  return `<div class="bar source-bar"><span>${escapeHtml(label)}</span>` +
    `<i style="width:${clampWidth(width)}%"></i><b>${value}</b></div>`;
}

function sourceDetailRowsHtml(item: GeoSourceDistributionItem): string {
  return (item.details || []).map((detail: GeoCitationPageDetail): string =>
    `<div class="source-detail-row"><i aria-hidden="true"></i><div>` +
    `<b>${text(detail.title, '（无标题）')}</b>` +
    `<a href="${escapeHtml(detail.url)}" target="_blank" rel="noreferrer noopener">${escapeHtml(detail.url)}</a>` +
    `<small>${escapeHtml((detail.platforms || []).join('、') || '—')} · ${plain(detail.count)} 条回答引用</small>` +
    `</div></div>`).join('');
}

function sourceRowHtml(item: GeoSourceDistributionItem, index: number, relativeWidth: number): string {
  const label = item.domain
    ? siteLabelOf(item.domain)
    : text(item.label, item.domain);
  const count = Number(item.count);
  const countText = Number.isFinite(count) ? `${plain(item.count)} 次` : '—';
  const detailRows = item.isOther ? '' : sourceDetailRowsHtml(item);
  if (!detailRows) {
    return barHtml(
      item.isOther ? `其他来源` : label,
      relativeWidth,
      countText,
    );
  }
  const name = label;
  return `<div class="source-item">` +
    `<button class="bar source-bar" type="button" aria-expanded="false" ` +
    `aria-controls="source-details-${index}" aria-label="展开 ${escapeHtml(name)} 的引用明细">` +
    `<span>${escapeHtml(label)}<em class="chev" aria-hidden="true">▸</em></span>` +
    `<i style="width:${relativeWidth}%"></i><b>${countText}</b></button>` +
    `<div class="source-details" id="source-details-${index}" hidden>${detailRows}</div>` +
    `</div>`;
}

function metricsSection(facts: GeoFacts, analysis: GeoAnalysis): string {
  const groups = METRIC_GROUPS.map((group: GeoMetricGroup, index: number): string => {
    const metrics = (facts.metrics || []).filter((metric: GeoAnalyzeMetric) => metric.group === group);
    if (!metrics.length) return '';
    return groupCardHtml(group, index, metrics);
  }).join('');

  const sourceItems = (facts.sourceDistribution || [])
    .filter((item: GeoSourceDistributionItem) => !item.isOther);
  const maxShare = sourceItems.reduce(
    (max: number, item: GeoSourceDistributionItem): number => Math.max(max, Number(item.share) || 0),
    0,
  );
  const sourceBars = sourceItems.length
    ? sourceItems
        .map((item: GeoSourceDistributionItem, index: number): string =>
          sourceRowHtml(item, index, maxShare > 0 ? Math.max(2, clampWidth(((Number(item.share) || 0) / maxShare) * 100)) : 0))
        .join('')
    : '<p class="live-empty">本期 AI 回答未提供有效引用链接</p>';
  const citationNote = sourceItems.length
    ? `<p class="source-note">统计单位为去重后的“回答—URL”引用对（四大 AI 平台合并统计，不按平台分组），共 ${plain(facts.citationTotal)} 次引用。</p>`
    : '';

  return `<section id="r3">${sectionHead('03', '指标全景')}` +
    `${introParagraph(analysis.metricPanoramaIntro)}` +
    `<div class="live-grid" id="trendGrid">` +
    `<div class="live-block"><h3>每日提及趋势</h3><p class="live-empty">正在读取趋势数据…</p></div>` +
    `<div class="live-block"><h3>每日推荐趋势</h3><p class="live-empty">正在读取趋势数据…</p></div>` +
    `</div>` +
    `<div class="metric-panorama">${groups}</div>` +
    `<div class="live-stack">` +
    `<div class="live-block" id="attitudeBlock"><h3>态度分布</h3><p class="live-empty">正在读取态度数据…</p></div>` +
    `<div class="live-block"><h3>引用来源分布</h3>${citationNote}${sourceBars}</div>` +
    `</div></section>`;
}

function sourceMatrixTable(rows: GeoSourceMatrixRow[]): string {
  const body = rows.map((row: GeoSourceMatrixRow): string => {
    const levelClass = row.level === '高' ? 'lvl bad' : row.level === '中' ? 'lvl warn' : 'lvl ok';
    const levelText = escapeHtml(row.level || '低');
    return `<tr><td><b>${text(row.layer, EMPTY_NOTE)}</b></td><td>${text(row.current, EMPTY_NOTE)}</td>` +
      `<td>${text(row.quality, EMPTY_NOTE)}</td><td><span class="${levelClass}">${levelText}</span></td></tr>`;
  }).join('');
  return `<div class="table-wrap table-compact table-fixed"><table><colgroup>` +
    `<col style="width:14%"><col style="width:32%"><col style="width:38%">` +
    `<col style="width:16%"></colgroup>` +
    `<thead><tr><th>信源层</th><th>现状</th>` +
    `<th>质量评估</th><th>问题级别</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function aiAnswerTable(rows: GeoAiAnswerAssessmentRow[]): string {
  const body = rows.map((row: GeoAiAnswerAssessmentRow): string =>
    `<tr><td><b>${text(row.intentType, EMPTY_NOTE)}</b></td><td>${text(row.sampleQuestion, EMPTY_NOTE)}</td>` +
    `<td>${text(row.assessedAnswer, EMPTY_NOTE)}</td><td>${text(row.risk, EMPTY_NOTE)}</td></tr>`
  ).join('');
  return `<div class="table-wrap table-compact table-fixed"><table class="ai-answer-table">` +
    `<colgroup><col style="width:13%"><col style="width:24%"><col style="width:41%">` +
    `<col style="width:22%"></colgroup>` +
    `<thead><tr><th>意图类型</th><th>示例问题</th>` +
    `<th>推断 AI 回答现状</th><th>风险</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function diagnosisSection(analysis: GeoAnalysis): string {
  const introParas = (analysis.geoDiagnosisIntro || [])
    .map((para: string): string => introParagraph(para))
    .join('');
  return `<section id="r4">${sectionHead('04', 'GEO 现状诊断')}` +
    `${introParas}` +
    `<div class="sub-title">4.1 信源生态现状矩阵</div>` +
    `${sourceMatrixTable(analysis.sourceMatrix || [])}` +
    `<div class="sub-title">4.2 AI 回答现状推断评估</div>` +
    `${aiAnswerTable(analysis.aiAnswerAssessment || [])}</section>`;
}

const HARM_INDEX_LABELS: readonly string[] = ['一', '二', '三', '四', '五'];

/** detail 内关键数值高亮：高亮片段最长优先替换，避免短片段截断长片段 */
function highlightDetail(detail: string, highlights: string[]): string {
  let html = escapeHtml(detail);
  if (!highlights.length) return html;
  const fragments = highlights
    .filter((fragment: string): boolean => fragment.length > 0)
    .sort((a: string, b: string): number => b.length - a.length);
  for (const fragment of fragments) {
    const target = escapeHtml(fragment);
    if (!html.includes(target)) continue;
    html = html
      .split(target)
      .join(`<span class="hl-num">${target}</span>`);
  }
  return html;
}

function quoteHtml(quote: GeoIssueQuote): string {
  const platform = quote.platform ? platformLabelOf(quote.platform) : 'AI 平台';
  const source = quote.source || '原始回答';
  return `<blockquote class="qa-quote"><p>${escapeHtml(quote.text)}</p>` +
    `<footer>—— ${escapeHtml(platform)} · ${escapeHtml(source)}</footer></blockquote>`;
}

function issueHtml(issue: GeoIssue): string {
  const priorityClass = issue.priority === 'P0'
    ? 'lv-p0'
    : issue.priority === 'P1'
      ? 'lv-p1'
      : 'lv-p2';
  if (!issue.detail) return legacyIssueHtml(issue, priorityClass);

  const harms = (issue.harms || [])
    .map((harm: string, index: number): string => {
      const cleaned = harm.replace(/^影响[一二三四五][：:]?\s*/u, '');
      const label = HARM_INDEX_LABELS[index] ?? String(index + 1);
      return `<li><b>影响${label}：</b>${text(cleaned, EMPTY_NOTE)}</li>`;
    })
    .join('');
  const quotes = (issue.quotes || []).map((quote: GeoIssueQuote): string => quoteHtml(quote)).join('');
  const steps = (issue.action?.steps || [])
    .map((step: string): string => `<li>${text(step, EMPTY_NOTE)}</li>`)
    .join('');
  return `<article class="issue-card ${priorityClass}">` +
    `<header><em>${escapeHtml(issue.priority || 'P1')}</em><h4>${text(issue.title, '问题待补充')}</h4></header>` +
    `<p class="i-summary"><b>${text(issue.summary, EMPTY_NOTE)}</b></p>` +
    `<p class="i-detail">${highlightDetail(issue.detail, issue.highlights || [])}</p>` +
    quotes +
    `<ul class="harms">${harms}</ul>` +
    `<div class="fix"><p class="fix-head">处置建议 · ${escapeHtml(issue.action?.when || '90天内')}</p><ol>${steps}</ol></div></article>`;
}

/** 旧缓存问题卡：旧字段结构，按新模板版式渲染（无字段标签）保留 */
function legacyIssueHtml(issue: GeoIssue, priorityClass: string): string {
  const impacts = (issue.businessImpacts || [])
    .map((impact: string, index: number): string => {
      const cleaned = impact.replace(/^影响[一二三四五][：:]?\s*/u, '');
      const label = HARM_INDEX_LABELS[index] ?? String(index + 1);
      return `<li><b>影响${label}：</b>${text(cleaned, EMPTY_NOTE)}</li>`;
    })
    .join('');
  const actions = (issue.actions || [])
    .map((action: string): string => `<li>${text(action, EMPTY_NOTE)}</li>`)
    .join('');
  const evidence = text(issue.answerEvidence, '');
  const evidenceHtml = evidence
    ? `<blockquote class="qa-quote"><p>${evidence}</p></blockquote>`
    : '';
  return `<article class="issue-card ${priorityClass}">` +
    `<header><em>${escapeHtml(issue.priority || 'P2')}</em><h4>${text(issue.title, '问题待补充')}</h4></header>` +
    `<p class="i-summary">${text(issue.definition, EMPTY_NOTE)}</p>` +
    `<p class="i-detail">${text(issue.dataEvidence, EMPTY_NOTE)}</p>` +
    evidenceHtml +
    `<ul class="harms">${impacts}</ul>` +
    `<div class="fix"><p class="fix-head">处置建议 · ${escapeHtml(issue.timeline || '90天内')}</p><ol>${actions}</ol></div></article>`;
}

function issuesSection(analysis: GeoAnalysis): string {
  const cards = (analysis.issues || []).map((issue: GeoIssue): string => issueHtml(issue)).join('');
  return `<section id="r5">${sectionHead('05', '核心问题点')}${cards}</section>`;
}

function competitorTable(rows: GeoAnalyzeCompetitorRow[]): string {
  if (!rows.length) {
    return '<p class="live-empty">本期未监测到同组竞品数据</p>';
  }
  const body = rows.map((row: GeoAnalyzeCompetitorRow): string => {
    const rowClass = row.own ? ' class="own is-self"' : '';
    return `<tr${rowClass}><td><b>${text(row.name, EMPTY_NOTE)}</b>` +
      `<div class="cell-note">${text(row.company, '')}</div></td>` +
      `<td>${percent(row.brandMentionRate)}</td><td>${percent(row.voiceShare)}</td>` +
      `<td>${percent(row.recommendRate)}</td><td>${percent(row.top3CoverageRate)}</td>` +
      `<td>${percent(row.concernCoverageRate)}</td>` +
      `<td>${percent(row.positiveAttitudeRate)}</td></tr>`;
  }).join('');
  return `<div class="table-wrap table-compact competitor-metrics-table"><table><thead><tr>` +
    `<th>产品</th><th>品牌提及率</th><th>监测品牌声量份额</th><th>明确推荐率</th>` +
    `<th>Top-3 推荐覆盖率</th><th>问题覆盖率</th><th>正向态度占比</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function competitorEnergyTable(rows: GeoCompetitorInsight[]): string {
  if (!rows.length) {
    return '<p class="live-empty">本期无同组竞品的 GEO 势能分析</p>';
  }
  const body = rows.map((row: GeoCompetitorInsight): string =>
    `<tr><td><b>${text(row.competitor, EMPTY_NOTE)}</b></td><td>${text(row.company, EMPTY_NOTE)}</td>` +
    `<td>${text(row.typeInfo, EMPTY_NOTE)}</td><td>${text(row.contentThickness, EMPTY_NOTE)}</td>` +
    `<td>${text(row.weaknessOpportunity, EMPTY_NOTE)}</td></tr>`
  ).join('');
  return `<div class="table-wrap table-compact table-fixed"><table><colgroup>` +
    `<col style="width:14%"><col style="width:14%"><col style="width:24%">` +
    `<col style="width:24%"><col style="width:24%"></colgroup>` +
    `<thead><tr><th>竞品</th><th>企业</th>` +
    `<th>类型上市信息</th><th>内容语料厚度（GEO 势能）</th><th>竞品弱点与我方机会</th>` +
    `</tr></thead><tbody>${body}</tbody></table></div>`;
}

function competitorSection(analysis: GeoAnalysis, facts: GeoFacts): string {
  const conclusion = text(analysis.positioningConclusion, EMPTY_NOTE);
  return `<section id="r6">${sectionHead('06', '竞品分析')}` +
    `<div class="sub-title">6.1 竞品指标对比</div>${competitorTable(facts.competitors || [])}` +
    `<div class="sub-title">6.2 竞品 GEO 势能对标</div>` +
    `${competitorEnergyTable(analysis.competitorInsights || [])}` +
    `<div class="position-box"><p class="pos-head">卡位结论</p><p>${conclusion}</p></div></section>`;
}

function phaseHtml(phase: GeoPhase, index: number): string {
  const tone = index === 0 ? 'tone-p0' : index === 1 ? 'tone-p1' : 'tone-p2';
  const actions = (phase.actions || [])
    .map((action: string): string => `<li>${text(action, EMPTY_NOTE)}</li>`)
    .join('');
  return `<article class="phase-card ${tone}"><div class="phase-head"><div>` +
    `<small>${text(phase.window, '时间窗口待补充')}</small><h3>${text(phase.phase, '阶段')}</h3></div></div>` +
    `<p class="phase-goal">${text(phase.goal, EMPTY_NOTE)}</p>` +
    `<ul class="phase-actions">${actions}</ul>` +
    `<div class="phase-metrics"><em>验收指标</em><span>${text(phase.metrics, EMPTY_NOTE)}</span></div>` +
    `</article>`;
}

function roadmapSection(analysis: GeoAnalysis): string {
  const cards = (analysis.phases || [])
    .slice(0, 3)
    .map((phase: GeoPhase, index: number): string => phaseHtml(phase, index))
    .join('');
  return `<section id="r7">${sectionHead('07', '未来优化方向')}<div class="roadmap">${cards}</div></section>`;
}

function riskTable(rows: GeoRiskRow[]): string {
  const body = rows.map((row: GeoRiskRow): string =>
    `<tr><td><b>${text(row.name, EMPTY_NOTE)}</b></td><td>${text(row.description, EMPTY_NOTE)}</td>` +
    `<td>${text(row.control, EMPTY_NOTE)}</td></tr>`
  ).join('');
  return `<div class="table-wrap table-compact table-fixed"><table class="risk-table">` +
    `<colgroup><col style="width:14%"><col style="width:42%">` +
    `<col style="width:44%"></colgroup>` +
    `<thead><tr><th>风险</th><th>描述</th>` +
    `<th>控制措施</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function mechanismGrid(rows: GeoMechanismRow[]): string {
  const cards = rows.map((row: GeoMechanismRow): string =>
    `<article class="mech-card"><h3 class="mech-head">${text(row.name, EMPTY_NOTE)}</h3>` +
    `<p>${text(row.description, EMPTY_NOTE)}</p></article>`
  ).join('');
  return `<div class="mech-grid">${cards}</div>`;
}

function riskSection(analysis: GeoAnalysis): string {
  return `<section id="r8">${sectionHead('08', '风险点控制')}` +
    `<div class="sub-title">8.1 六大风险与控制措施</div>${riskTable(analysis.risks || [])}` +
    `<div class="sub-title">8.2 常态化机制</div>${mechanismGrid(analysis.mechanisms || [])}</section>`;
}

function metricDefinitions(facts: GeoFacts): string {
  const byKey = new Map<string, GeoAnalyzeMetric>();
  (facts.metrics || []).forEach((metric: GeoAnalyzeMetric): void => {
    byKey.set(metric.key, metric);
  });
  return GEO_METRIC_KEYS.map((key: GeoMetricKey): string => {
    const metric = byKey.get(key);
    const note = metric?.note ? escapeHtml(metric.note) : '口径见月度指标字典';
    return `<li><b>${escapeHtml(GEO_METRIC_LABELS[key])}</b>：${note}</li>`;
  }).join('');
}

function appendixSection(facts: GeoFacts): string {
  const platforms = MONITOR_PLATFORMS
    .map((name: string): string => `<li>监测平台：${escapeHtml(name)}</li>`)
    .join('');
  return `<section id="r9">${sectionHead('09', '附录')}` +
    `<div class="sub-title">9.1 指标定义</div>` +
    `<ul class="fine-list">${metricDefinitions(facts)}</ul>` +
    `<div class="sub-title">9.2 主要信息源</div>` +
    `<ul class="fine-list">${platforms}` +
    `<li>市场部 GEO 监测系统 2026-11 期监测数据</li></ul>` +
    `<div class="sub-title">9.3 验证与复核</div>` +
    `<ul class="fine-list"><li>指标口径经数据团队复核</li>` +
    `<li>AI 生成内容经人工审阅</li><li>医学表述需专业人员复核</li></ul>` +
    `<p class="matrix-note">${escapeHtml(CLOSING_NOTE)}</p></section>`;
}

/** 固定九章报告模板：所有数字来自 facts，AI 文本经转义后进入模板 */
export function renderReportHtml(
  facts: GeoFacts,
  analysis: GeoAnalysis,
  meta: GeoAnalyzeMeta
): string {
  return stripPpUnits([
    heroSection(facts, meta),
    navSection(),
    '<div class="report-body">',
    summarySection(facts, analysis),
    brandSection(facts),
    metricsSection(facts, analysis),
    diagnosisSection(analysis),
    issuesSection(analysis),
    competitorSection(analysis, facts),
    roadmapSection(analysis),
    riskSection(analysis),
    appendixSection(facts),
    '</div>',
  ].join(''));
}
