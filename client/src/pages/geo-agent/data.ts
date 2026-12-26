import { capabilityClient } from '@lark-apaas/client-toolkit';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { GEO_REPORT_CATEGORIES } from '@shared/api.interface';
import type {
  GeoAnalyzeIntroBackfillResponse,
  GeoAnalyzeReportResponse,
  GeoAnalyzeRequest,
  GeoAnalyzeStartResponse,
  GeoAnalyzeStatusResponse,
  GeoCitationStatsResponse,
  GeoCompetitorItem,
  GeoDataStatus,
  GeoOverview,
  GeoProductItem,
  GeoReportAccessView,
  GeoReportBrief,
  GeoTrendPoint,
  GeoDevSettings,
  GeoPromptTemplate,
  LatestGeoGeneratedReport,
  MetricDictionaryResponse,
  SaveGeoGeneratedReportRequest,
  GeoNextPlan,
} from '@shared/api.interface';
import type { GeoInsightMascotQaOneOutput } from '@shared/plugin-types';

export const BASE = (process.env.CLIENT_BASE_PATH || '/').replace(/\/$/, '');

export const CATEGORIES: string[] = [...GEO_REPORT_CATEGORIES];

export interface ReportWindow {
  start: string;
  end: string;
}

export const REPORT_WINDOWS: Record<string, ReportWindow> = {
  示例组A: { start: '2026-10-28', end: '2026-11-27' },
  示例组B: { start: '2026-10-28', end: '2026-11-27' },
  '示例组C': { start: '2026-11-01', end: '2026-11-30' },
  '示例组D': { start: '2026-11-01', end: '2026-11-30' },
  示例组E: { start: '2026-11-01', end: '2026-11-30' },
  示例组F: { start: '2026-11-01', end: '2026-11-30' },
  示例组G: { start: '2026-11-01', end: '2026-11-30' },
};

export const RANGE_LABEL = '2026-10-28 ~ 2026-11-27';

export interface ReportPayload {
  fragment: string;
  cached: boolean;
  facts: { period_label?: string };
  generated_at?: string;
}

export async function loadReport(
  category: string,
  month: string,
  _force?: boolean
): Promise<ReportPayload> {
  return {
    fragment: '<p>此版本不附带历史报告。请先在自己的环境中导入数据并生成报告。</p>',
    cached: false, facts: {},
  };
}

async function getJSON<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await axiosForBackend.get(url);
    if (response.status === 403) {
      logger.warn('geo-report 接口无权限', url);
      return fallback;
    }
    return response.data as T;
  } catch (error) {
    logger.error('geo-report 接口请求失败', error);
    return fallback;
  }
}

export async function fetchNextPlan(
  category: string,
): Promise<GeoNextPlan | null> {
  try {
    const response = await axiosForBackend.get(
      `/api/next-plan?category=${encodeURIComponent(category)}`,
    );
    if (response.status === 403 || !response.data?.category) return null;
    return response.data as GeoNextPlan;
  } catch (error) {
    logger.error('下一步计划读取失败', error);
    return null;
  }
}

export async function saveNextPlan(
  category: string,
  content: string,
): Promise<GeoNextPlan> {
  const response = await axiosForBackend.post('/api/next-plan', {
    category,
    content,
  });
  if (response.status === 403) {
    throw new Error('您没有编辑权限，无法保存下一步计划');
  }
  return response.data as GeoNextPlan;
}

export async function fetchReportAccess(): Promise<GeoReportAccessView> {
  const response = await axiosForBackend.get('/api/geo-report/access');
  if (!Array.isArray(response.data?.categories)) {
    throw new Error('访问权限接口返回异常');
  }
  return response.data as GeoReportAccessView;
}

export async function fetchGeoStatus(): Promise<GeoDataStatus | null> {
  const data = await getJSON<GeoDataStatus | null>('/api/geo-report/status', null);
  return data && data.ok ? data : null;
}

export async function fetchDevSettings(): Promise<GeoDevSettings | null> {
  return getJSON<GeoDevSettings | null>('/api/developer/settings', null);
}

export async function fetchDevPromptTemplate(): Promise<GeoPromptTemplate | null> {
  return getJSON<GeoPromptTemplate | null>('/api/developer/prompt', null);
}

export async function fetchDevAccess(): Promise<boolean> {
  return getJSON<boolean>('/api/developer/access', false);
}

export async function fetchGeoProducts(): Promise<GeoProductItem[]> {
  return getJSON<GeoProductItem[]>('/api/geo-report/products', []);
}

export async function fetchGeoOverview(
  productName: string,
  start: string,
  end: string
): Promise<GeoOverview | null> {
  const query = `productName=${encodeURIComponent(productName)}&start=${start}&end=${end}`;
  return getJSON<GeoOverview | null>(`/api/geo-report/overview?${query}`, null);
}

export async function fetchCitationStats(
  category: string,
  start: string,
  end: string
): Promise<GeoCitationStatsResponse | null> {
  const query = `category=${encodeURIComponent(category)}&start=${start}&end=${end}`;
  return getJSON<GeoCitationStatsResponse | null>(
    `/api/citation-stats?${query}`,
    null
  );
}

export async function fetchGeoTrend(
  productName: string,
  start: string,
  end: string
): Promise<GeoTrendPoint[]> {
  const query = `productName=${encodeURIComponent(productName)}&start=${start}&end=${end}`;
  return getJSON<GeoTrendPoint[]>(`/api/geo-report/trend?${query}`, []);
}

export async function fetchGeoCompetitors(
  productName: string,
  start: string,
  end: string
): Promise<GeoCompetitorItem[]> {
  const query = `productName=${encodeURIComponent(productName)}&start=${start}&end=${end}`;
  return getJSON<GeoCompetitorItem[]>(`/api/geo-report/competitors?${query}`, []);
}

export async function fetchGeoBrief(
  productName: string,
  start: string,
  end: string
): Promise<GeoReportBrief | null> {
  const query = `productName=${encodeURIComponent(productName)}&start=${start}&end=${end}`;
  return getJSON<GeoReportBrief | null>(`/api/geo-report/brief?${query}`, null);
}

export async function fetchMetricDictionary(
  category: string,
  start: string,
  end: string
): Promise<MetricDictionaryResponse> {
  const query =
    `category=${encodeURIComponent(category)}` +
    `&start=${encodeURIComponent(start)}` +
    `&end=${encodeURIComponent(end)}`;
  try {
    const response = await axiosForBackend.get(`/api/metrics?${query}`);
    if (response.status === 403) {
      logger.warn('指标字典接口无权限', category);
      return { groups: [] };
    }
    return response.data as MetricDictionaryResponse;
  } catch (error) {
    logger.error('指标字典接口请求失败', error);
    return { groups: [] };
  }
}

export async function fetchLatestGenerated(
  productName: string
): Promise<LatestGeoGeneratedReport | null> {
  return getJSON<LatestGeoGeneratedReport | null>(
    `/api/geo-report/generated/latest?productName=${encodeURIComponent(productName)}`,
    null
  );
}

export async function startGeoAnalyze(
  body: GeoAnalyzeRequest
): Promise<GeoAnalyzeStartResponse> {
  try {
    const response = await axiosForBackend.post('/api/analyze', body);
    if (response.status === 403) {
      throw new Error('没有权限执行重新分析');
    }
    return response.data as GeoAnalyzeStartResponse;
  } catch (error) {
    logger.error('提交重新分析任务失败', error);
    throw error instanceof Error ? error : new Error('重新分析任务提交失败');
  }
}

export interface AnalyzeWindowRange {
  startDate: string;
  endDate: string;
}

export async function fetchGeoAnalyzeStatus(
  category: string,
  month: string,
  range?: AnalyzeWindowRange
): Promise<GeoAnalyzeStatusResponse> {
  const query = `category=${encodeURIComponent(category)}&month=${encodeURIComponent(month)}`
    + (range ? `&startDate=${range.startDate}&endDate=${range.endDate}` : '');
  const response = await axiosForBackend.get(`/api/analyze/status?${query}`);
  if (response.status === 403) {
    throw new Error('没有权限查询重新分析状态');
  }
  return response.data as GeoAnalyzeStatusResponse;
}

export interface GeoAnalyzeReportLookup {
  report: GeoAnalyzeReportResponse | null;
  caliberStale: boolean;
}

const isCaliberStaleResponse = (body: unknown): boolean => {
  const message = (
    body as { error?: { message?: string } } | undefined
  )?.error?.message;
  return typeof message === 'string' && message.includes('统计口径已升级');
};

export async function fetchGeoAnalyzeReport(
  category: string,
  month?: string,
  range?: AnalyzeWindowRange
): Promise<GeoAnalyzeReportLookup> {
  const query = (month
    ? `category=${encodeURIComponent(category)}&month=${encodeURIComponent(month)}`
    : `category=${encodeURIComponent(category)}`)
    + (range ? `&startDate=${range.startDate}&endDate=${range.endDate}` : '');
  try {
    const response = await axiosForBackend.get(`/api/analyze/report?${query}`);
    if (response.status === 404) {
      return { report: null, caliberStale: isCaliberStaleResponse(response.data) };
    }
    if (response.status === 403) {
      logger.warn('重新分析报告无权限', category);
      return { report: null, caliberStale: false };
    }
    return { report: response.data as GeoAnalyzeReportResponse, caliberStale: false };
  } catch (error) {
    const status = (error as { response?: { status?: number } }).response?.status;
    if (status === 404) {
      const data = (error as { response?: { data?: unknown } }).response?.data;
      return { report: null, caliberStale: isCaliberStaleResponse(data) };
    }
    logger.error('读取重新分析报告失败', error);
    return { report: null, caliberStale: false };
  }
}

/** 旧缓存报告补全 03/04 章节开篇分析（后端只补两段文字，其余内容不动） */
export async function backfillReportIntros(
  category: string,
  month: string,
  range?: AnalyzeWindowRange
): Promise<GeoAnalyzeIntroBackfillResponse | null> {
  try {
    const response = await axiosForBackend.post('/api/analyze/intros', {
      category,
      month,
      ...(range ? { startDate: range.startDate, endDate: range.endDate } : {}),
    });
    return response.data as GeoAnalyzeIntroBackfillResponse;
  } catch (error) {
    logger.warn('章节开篇补全请求失败', error);
    return null;
  }
}

export async function saveGeneratedReport(
  payload: SaveGeoGeneratedReportRequest
): Promise<{ id: string } | null> {
  try {
    const response = await axiosForBackend.post('/api/geo-report/generated', payload);
    if (response.status !== 200 && response.status !== 201) {
      logger.error('生成报告保存失败', response.status);
      return null;
    }
    return response.data as { id: string };
  } catch (error) {
    logger.error('生成报告保存失败', error);
    return null;
  }
}

type StreamRecord = Record<string, unknown>;

function isAsyncIterable(value: unknown): value is AsyncIterable<StreamRecord> {
  return (
    !!value &&
    typeof (value as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function'
  );
}

function normalizeStream(resultOrStream: unknown): AsyncIterable<StreamRecord> {
  if (isAsyncIterable(resultOrStream)) {
    return resultOrStream;
  }
  if (
    resultOrStream &&
    typeof resultOrStream === 'object' &&
    'output' in (resultOrStream as StreamRecord) &&
    isAsyncIterable((resultOrStream as StreamRecord).output)
  ) {
    return (resultOrStream as StreamRecord).output as AsyncIterable<StreamRecord>;
  }
  throw new Error('Invalid callStream result: cannot find AsyncIterable stream');
}

export async function askFeishuAI(
  prompt: string,
  onDelta?: (partial: string) => void
): Promise<string> {
  const stream = capabilityClient
    .load('geo_insight_mascot_qa_1')
    .callStream<GeoInsightMascotQaOneOutput>('textGenerate', { prompt });
  let result = '';
  for await (const chunk of normalizeStream(stream)) {
    const delta = typeof chunk.content === 'string' ? chunk.content : '';
    if (delta) {
      result += delta;
      if (onDelta) onDelta(result);
    }
  }
  return result;
}

export const DEMO_SETTINGS = {
  database_configured: false,
  db_host: '127.0.0.1',
  db_port: 3306,
  db_user: '',
  db_name: 'geo_demo',
  db_password: '',
};
