import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { GeoProductItem, MetricDictionaryResponse } from '@shared/api.interface';

export interface MetricDictionaryQuery {
  category?: string;
  month?: string;
}

export async function fetchMetricDictionary(
  query: MetricDictionaryQuery,
): Promise<MetricDictionaryResponse> {
  const params: Record<string, string> = {};
  if (query.category) params.category = query.category;
  if (query.month) params.month = query.month;

  const response = await axiosForBackend.get('/api/metrics', { params });
  if (response.status === 403) {
    throw new Error('没有权限查看指标字典');
  }
  return response.data as MetricDictionaryResponse;
}

export async function fetchMetricProductGroups(): Promise<GeoProductItem[]> {
  const response = await axiosForBackend.get('/api/geo-report/products');
  if (response.status === 403) {
    throw new Error('没有权限读取产品业务组');
  }
  return (response.data ?? []) as GeoProductItem[];
}
