/** 页面访问埋点接口路径，自身不计入接口请求统计 */
export const TRACK_PATH = '/api/app-analytics/track';

/** 接口统计两次落库的最小间隔（毫秒），仅在请求上下文内触发，不起定时器 */
export const FLUSH_INTERVAL_MS = 60_000;

/** 内存计数器达到该数量时立即落库，避免长时间无请求时堆积 */
export const FLUSH_COUNTER_LIMIT = 200;

export const REQUEST_TOTAL_KEY = 'req_total';
export const REQUEST_ERROR_KEY = 'req_error';

export interface LatencyBucket {
  key: string;
  /** 桶上界（毫秒），最后一档为 Infinity */
  max: number;
}

/** 延迟分桶：写入时按耗时落桶，读取时按桶估算 P50 / P99 */
export const LATENCY_BUCKETS: LatencyBucket[] = [
  { key: 'lat_0_50', max: 50 },
  { key: 'lat_50_100', max: 100 },
  { key: 'lat_100_200', max: 200 },
  { key: 'lat_200_500', max: 500 },
  { key: 'lat_500_1000', max: 1000 },
  { key: 'lat_1000_2000', max: 2000 },
  { key: 'lat_2000_5000', max: 5000 },
  { key: 'lat_5000_plus', max: Number.POSITIVE_INFINITY },
];

/** 最后一档（≥5000ms）在分位数估算里的取值 */
export const LATENCY_OPEN_BUCKET_MS = 5000;
