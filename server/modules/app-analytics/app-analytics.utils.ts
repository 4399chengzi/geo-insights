import {
  LATENCY_BUCKETS,
  LATENCY_OPEN_BUCKET_MS,
} from './app-analytics.constants';

const PAGE_MAX_LENGTH = 255;
const MOBILE_UA = /android|iphone|ipad|ipod|harmonyos|mobile|windows phone/i;

/** 业务日期统一按 Asia/Shanghai 取自然日 */
export function shanghaiDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function latencyBucketKey(durationMs: number): string {
  const bucket = LATENCY_BUCKETS.find((item: { max: number }) => durationMs < item.max);
  return (bucket ?? LATENCY_BUCKETS[LATENCY_BUCKETS.length - 1]).key;
}

/** 按分桶计数估算分位数：命中桶取桶上界，最后一档取 5000ms */
export function percentileFromBuckets(
  counts: Map<string, number>,
  quantile: number,
): number {
  const total = LATENCY_BUCKETS.reduce(
    (sum: number, bucket: { key: string }) => sum + (counts.get(bucket.key) ?? 0),
    0,
  );
  if (total <= 0) return 0;
  const target = total * quantile;
  let cumulative = 0;
  for (const bucket of LATENCY_BUCKETS) {
    cumulative += counts.get(bucket.key) ?? 0;
    if (cumulative >= target) {
      return Number.isFinite(bucket.max) ? bucket.max : LATENCY_OPEN_BUCKET_MS;
    }
  }
  return LATENCY_OPEN_BUCKET_MS;
}

/** 归一页面路径：去查询串与尾斜杠，动态段收敛成模板；非法路径返回 null */
export function normalizePagePath(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return null;
  const path = trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const normalized = path.startsWith('/dashboard/answer/')
    ? '/dashboard/answer/:attemptId'
    : path;
  return normalized.slice(0, PAGE_MAX_LENGTH);
}

export function deviceTypeOf(userAgent: string, chUaMobile: string): 'desktop' | 'mobile' {
  if (chUaMobile === '?1') return 'mobile';
  return MOBILE_UA.test(userAgent) ? 'mobile' : 'desktop';
}
