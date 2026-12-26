export interface ReportProfile {
  subject: string;
  category: string;
}

export const REPORT_PROFILES: Record<string, ReportProfile> = {};

export function normalizeCategoryKey(value: string): string {
  return String(value ?? '').replace(/\s+/g, '').replace(/＆/g, '&');
}

export function lookupReportProfile(category: string): ReportProfile | null {
  const key = normalizeCategoryKey(category);
  if (!key) return null;
  const matched = Object.keys(REPORT_PROFILES).find((name: string): boolean => normalizeCategoryKey(name) === key);
  return matched ? REPORT_PROFILES[matched] : null;
}

export function formatReportDate(value: string | null | undefined): string {
  const matched = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matched) return `${matched[1]}年${Number(matched[2])}月${Number(matched[3])}日`;
  return String(value ?? '').trim() || '—';
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface ReportHeroInput {
  category: string;
  fallbackSubject?: string;
  fallbackCategory?: string;
  periodText: string;
  reportDate: string;
}

export function buildReportHero(input: ReportHeroInput): string {
  const profile = lookupReportProfile(input.category);
  const subject = (profile?.subject || input.fallbackSubject || input.category || '').trim();
  const category = (profile?.category || input.fallbackCategory || '').trim() || '—';
  const periodText = (input.periodText || '本期').trim();
  const reportDate = (input.reportDate || '—').trim();
  return `<section class="report-hero"><div><span>GEO · 产品专项月报</span><h1>${escapeHtml(subject)}<br>GEO 现状、竞品与优化策略调研</h1><p class="hero-deck">面向生成式引擎（DeepSeek / 豆包 / 通义千问 / 腾讯元宝）的品牌可见性诊断：现状盘点 → 问题分级 → 六竞品对标 → 三阶段优化路线 → 风险控制矩阵</p><div class="hero-meta"><div><small>调研对象</small><b>${escapeHtml(subject)} · 示例机构</b></div><div><small>报告日期</small><b>${escapeHtml(reportDate)}</b></div><div><small>调研方式</small><b>${escapeHtml(periodText)}市场部GEO监测系统 + 公开信源检索 + 信源生态分析</b></div><div><small>品类</small><b>${escapeHtml(category)}</b></div></div></div></section>`;
}
