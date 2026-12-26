import type { GeoReportBrief } from '@shared/api.interface';
import { lookupBrandProfile } from './brand-profiles';

export interface ReportBriefStats {
  mentionRate: string;
  voiceShare: string;
  recommendation: string;
  top3Coverage: string;
  positive: string;
  negative: string;
  mixed: string;
  neutral: string;
  competitorTop: string;
  bestPlatform: string;
  trendPeak: string;
}

function pct(numerator: number, denominator: number): string {
  if (!denominator) return '暂无数据';
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function count(numerator: number, denominator: number): string {
  return `${numerator}/${denominator}`;
}

export function computeBriefStats(brief: GeoReportBrief): ReportBriefStats {
  const o = brief.overview;
  const competitors = [...brief.competitors]
    .filter((item) => !brief.matchedProductNames.includes(item.productName))
    .sort((a, b) => b.mentionCount - a.mentionCount);
  const bestPlatform = [...o.platforms].sort(
    (a, b) => b.mentionCount - a.mentionCount
  )[0];
  const peak = [...brief.trend].sort((a, b) => b.mentionCount - a.mentionCount)[0];
  return {
    mentionRate: pct(o.mentionRate.numerator, o.mentionRate.denominator),
    voiceShare: pct(o.voice.numerator, o.voice.denominator),
    recommendation: pct(o.recommendation.numerator, o.recommendation.denominator),
    top3Coverage: pct(o.top3Coverage.numerator, o.top3Coverage.denominator),
    positive: String(o.attitude.positive),
    negative: String(o.attitude.negative),
    mixed: String(o.attitude.mixed),
    neutral: String(o.attitude.neutral),
    competitorTop: competitors[0]
      ? `${competitors[0].productName}（声量 ${competitors[0].mentionCount}）`
      : '暂无数据',
    bestPlatform: bestPlatform ? `${bestPlatform.platform}（提及 ${bestPlatform.mentionCount}）` : '暂无数据',
    trendPeak: peak ? `${peak.statDate}（提及 ${peak.mentionCount}）` : '暂无数据',
  };
}

export const DEFAULT_REPORT_PROMPT_TEMPLATE = `你是"GEO 洞察"产品的资深医药数字营销分析师。请基于以下真实统计数据，为产品「{{productName}}」（库内对应产品：{{matchedProducts}}，统计窗口 {{window}}）生成一份 GEO（生成式引擎优化）分析报告。

{{statsBlock}}

【品牌产品资料】（撰写 02 品牌速览时使用，不得编造资料之外的医学、适应症、用法用量信息）
{{profileBlock}}

【输出要求】
1. 只输出一段 HTML 片段（不是完整 HTML 文档，禁止 <!DOCTYPE>、<html>、<head>、<body>、<style>、<script> 标签），以 <div class="report-body"> 开头、</div> 结尾。
2. 结构必须是且仅是以下 9 个 section，顺序固定，section id 与标题一字不差：

<div class="report-body">
<section id="r1"><div class="section-title"><b>01</b><h2>执行摘要</h2></div>……</section>
<section id="r2"><div class="section-title"><b>02</b><h2>品牌速览</h2></div>……</section>
<section id="r3"><div class="section-title"><b>03</b><h2>指标全景</h2></div>……</section>
<section id="r4"><div class="section-title"><b>04</b><h2>GEO 现状诊断</h2></div>……</section>
<section id="r5"><div class="section-title"><b>05</b><h2>核心问题点</h2></div>……</section>
<section id="r6"><div class="section-title"><b>06</b><h2>竞品分析</h2></div>……</section>
<section id="r7"><div class="section-title"><b>07</b><h2>未来优化方向</h2></div>……</section>
<section id="r8"><div class="section-title"><b>08</b><h2>风险点控制</h2></div>……</section>
<section id="r9"><div class="section-title"><b>09</b><h2>附录</h2></div>……</section>
</div>

3. 可用的 CSS class（保持与报告系统样式一致，仅使用下列 class，不要自造 class）：
- 章节开篇段落：<p class="section-intro">开篇分析文字</p>
- 指标组：<div class="kpis"><div class="kpi"><div class="kpi-label">标签</div><div class="kpi-value">数值</div><div class="kpi-sub">说明</div></div></div>
- 结论清单：<ul class="judgments"><li><span class="metric-term">指标名</span><span class="kw num">数值</span>：结论</li></ul>
- 品牌卡：<div class="brand-card"><div class="brand-card-head">标题</div><div class="brand-card-body">正文</div></div>
- 路线图：<ul class="roadmap"><li><div class="roadmap-step">阶段名</div><div class="roadmap-body">行动项</div></li></ul>
- 问题卡：<article class="issue-card lv-p0"><header><em>P0</em><h4>概括业务矛盾的标题</h4></header><p class="i-summary"><b>一句话判断（解释标题，不重复标题）</b></p><p class="i-detail">约 150-230 字完整分析段：先用真实指标说明现象，再解释对 GEO 业务意味着什么，关键数值用 <span class="hl-num">高亮</span></p><blockquote class="qa-quote"><p>真实回答摘录原文（保留完整句子，删节用……）</p><footer>—— 平台名 · 证据说明</footer></blockquote><ul class="harms"><li><b>影响一：</b>…</li><li><b>影响二：</b>…</li><li><b>影响三：</b>…</li></ul><div class="fix"><p class="fix-head">处置建议 · 30天内</p><ol><li>优先处理的具体问题或机会</li><li>具体补充的信息、证据或对比内容</li><li>用哪些指标如何按同口径复测</li></ol></div></article>；标题概括问题而非只报指标，一句话判断与标题有区别；三条影响各有侧重不重复；三条建议具体可执行；摘录只能逐字引用真实回答、保留完整句子删节用……、无合适原文则整个 qa-quote 不写，不得编造回答或 ID，footer 来源固定为「—— 平台名 · 证据说明」；处置时间与问题紧迫性匹配、不统一写立即，时间并入处置建议标题、不另写处理时限行
- 表格：用 <table class="data-table"><thead><tr><th>…</th></tr></thead><tbody><tr><td>…</td></tr></tbody></table>
- 高亮数值用 <span class="kw num">数值</span>；术语用 <span class="metric-term">术语</span>；强调用 <strong>。
4. 全文总长度控制在 6000 字符以内。每个 section 紧凑精炼：执行摘要 3-5 句话 + 一组 kpis；指标全景一个 section-intro 开篇段 + 一组 kpis + 一条 judgments；GEO 现状诊断两个 section-intro 开篇段 + 4.1 矩阵 + 4.2 评估；竞品分析用 data-table 列 Top6-8 竞品；优化方向用 roadmap 列 4 个阶段；核心问题点 2-3 个 issue-card。
5. 所有数值必须来自上方真实统计数据，不得编造。分析口径：mentions=AI 平台回答中提到产品的次数，valid answers=有效样本回答数。
6. 02 品牌速览必须基于【品牌产品资料】真实信息组织，不得使用“资料待补充”等占位表述；资料未覆盖的字段直接省略，不要臆造。
7. 直接输出 HTML 片段本身，前后不要加任何解释、引号或 markdown 代码块标记。
8. 03 指标全景的 section-title 之后必须紧跟一个 <p class="section-intro"> 开篇段（约180-260字）：像熟悉业务的人解释本期整体状态——品牌在 AI 回答中是否容易被看见、被提到之后明确推荐与推荐位置表现如何、与同组竞品最值得关注的差距或优势是什么；只选3-5个关键数字并说明含义，结尾一句指出阅读下方指标时最该关注什么；不重复执行摘要、不逐项复述指标。领先、落后、均衡等情况按本期数据分别判断，不套固定结论。
9. 04 GEO 现状诊断的 section-title 之后、4.1 小节之前必须紧跟两个 <p class="section-intro"> 段落（合计约250-350字）：第一段从回答内容与问题场景分析——AI 通常在哪些问题中提到或推荐我们、哪些场景仍然缺席或更倾向推荐竞品、当前最值得核查的内容短板；第二段从引用来源域名分布分析——AI 主要从哪些网站获取信息、这些来源能否帮助用户理解产品和做出比较、后续应优先核对或补充哪类内容。引用来源只能用引用域名统计数字，不用四大 AI 平台的回答数量；数字逐字取自统计数据，只使用当前产品当前窗口数据；原因无证据写「可能与…有关」，不写成已确认根因；语言自然具体，不用「数据依据/业务影响/建议动作」等标签句式。`;

function buildStatsBlock(brief: GeoReportBrief, stats: ReportBriefStats): string {
  const trendText = brief.trend
    .map((p) => `${p.statDate}提及${p.mentionCount}/有效${p.validAnswerCount}/Top3出现${p.top3Count}`)
    .join('；');
  const competitorText = brief.competitors
    .slice(0, 12)
    .map((c) => `${c.productName}：提及${c.mentionCount}/有效回答${c.validAnswerCount}`)
    .join('；');
  const platformText = brief.overview.platforms
    .map((p) => `${p.platform}：提及${p.mentionCount}/有效回答${p.validAnswerCount}`)
    .join('；');
  return `【统计数据】
- 品牌提及率：${stats.mentionRate}
- 声量份额（voice share）：${stats.voiceShare}
- 推荐倾向率：${stats.recommendation}
- Top3 覆盖率：${stats.top3Coverage}（${count(brief.overview.top3Coverage.numerator, brief.overview.top3Coverage.denominator)}）
- 首位覆盖率：${count(brief.overview.firstRankCoverage.numerator, brief.overview.firstRankCoverage.denominator)}
- 机会分：${count(brief.overview.opportunity.numerator, brief.overview.opportunity.denominator)}
- 情感分布：正面${stats.positive} / 中性${stats.neutral} / 负面${stats.negative} / 混合${stats.mixed}（可评价 ${brief.overview.attitude.evaluable}）
- 平台表现：${platformText}
- 竞品声量 Top：${competitorText}
- 日趋势：${trendText}
- 声量峰值日：${stats.trendPeak}
- 表现最佳平台：${stats.bestPlatform}`;
}

function buildProfileBlock(productName: string): string {
  const profile = lookupBrandProfile(productName);
  if (!profile) return '（无本产品资料，可省略产品基本信息描述）';
  return [
    `- 品牌：${profile.brandName}（${profile.commonName}）`,
    `- 产品类别：${profile.productCategory}`,
    `- 适应症/功能主治：${profile.indication}`,
    `- 用法用量：${profile.dosage}`,
    `- 生产企业：${profile.manufacturer}`,
    `- 产品特点：${profile.features}`,
    `- 资料来源：${profile.sources}`,
  ].join('\n');
}

export function renderReportPrompt(
  template: string,
  brief: GeoReportBrief,
  stats: ReportBriefStats
): string {
  const values: Record<string, string> = {
    productName: brief.productName,
    matchedProducts: brief.matchedProductNames.join('、') || brief.productName,
    window: `${brief.window.start} ~ ${brief.window.end}`,
    statsBlock: buildStatsBlock(brief, stats),
    profileBlock: buildProfileBlock(brief.productName),
  };
  return template.replace(
    /\{\{(productName|matchedProducts|window|statsBlock|profileBlock)\}\}/g,
    (_match: string, key: string) => values[key] ?? ''
  );
}

export function buildReportPrompt(brief: GeoReportBrief, stats: ReportBriefStats): string {
  return renderReportPrompt(DEFAULT_REPORT_PROMPT_TEMPLATE, brief, stats);
}
