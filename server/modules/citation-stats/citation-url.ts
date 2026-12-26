const TRACKING_PARAM_NAMES = new Set(['gclid', 'fbclid', 'yclid', 'msclkid']);

const PLATFORM_LABELS: Record<string, string> = {
  doubao: '豆包',
  deepseek: 'DeepSeek',
  qwen: '通义千问',
  yuanbao: '腾讯元宝',
};

import { siteLabelOf as sharedSiteLabelOf } from '@shared/site-labels';

export const platformLabelOf = (platform: string): string =>
  PLATFORM_LABELS[platform] ?? platform;

export const siteLabelOf = (domain: string): string =>
  sharedSiteLabelOf(domain);

const isTrackingParam = (name: string): boolean => {
  const key = name.toLowerCase();
  return key.startsWith('utm_') || TRACKING_PARAM_NAMES.has(key);
};

/** URL 规范化：主机小写、去 # 片段、去追踪参数、去默认端口；非法链接返回 null */
export function normalizeCitationUrl(raw: string): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.')) return null;
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (isTrackingParam(key)) parsed.searchParams.delete(key);
  }
  if (
    (parsed.protocol === 'https:' && parsed.port === '443') ||
    (parsed.protocol === 'http:' && parsed.port === '80')
  ) {
    parsed.port = '';
  }
  return `${parsed.protocol}//${host}${parsed.pathname}${parsed.search}`;
}

/** 域名汇总：仅合并 www 前缀，其他子域名分别统计 */
export function citationDomainOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export interface CitationPageAgg {
  count: number;
  title: string;
  platforms: Set<string>;
}

export interface CitationRawRow {
  attemptId: string | null;
  platform: string | null;
  url: string;
  title: string | null;
}

/** 去重“回答—URL”引用对并按域名汇总：同回答同 URL 只计 1 次，同域名不同页面分别计 */
export const aggregateCitationDomains = (
  rows: CitationRawRow[],
): { total: number; domainPages: Map<string, Map<string, CitationPageAgg>> } => {
  const seenPairs = new Set<string>();
  const domainPages = new Map<string, Map<string, CitationPageAgg>>();
  let total = 0;
  for (const row of rows) {
    const normalized = normalizeCitationUrl(row.url);
    if (!normalized) continue;
    const attemptId = row.attemptId ?? '';
    const pairKey = `${attemptId}|${normalized}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    const domain = citationDomainOf(normalized);
    if (!domain) continue;
    let pages = domainPages.get(domain);
    if (!pages) {
      pages = new Map<string, CitationPageAgg>();
      domainPages.set(domain, pages);
    }
    let page = pages.get(normalized);
    if (!page) {
      page = { count: 0, title: '', platforms: new Set<string>() };
      pages.set(normalized, page);
    }
    page.count += 1;
    if (!page.title && row.title) page.title = row.title;
    if (row.platform) page.platforms.add(row.platform);
    total += 1;
  }
  return { total, domainPages };
};
