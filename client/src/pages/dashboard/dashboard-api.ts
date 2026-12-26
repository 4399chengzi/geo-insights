import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { useQuery } from '@tanstack/react-query';
import { useQueryProgress } from '@client/src/pages/dashboard/progress';
import type {
  DashboardAnswerDetail,
  DashboardCollectionResponse,
  DashboardGroupSummaryResponse,
  DashboardGroupTrendsResponse,
  DashboardHomeResponse,
  DashboardMetaResponse,
  GeoCitationStatsResponse,
} from '@shared/api.interface';

export interface DashboardRange {
  start: string;
  end: string;
  platform: string;
}

export class DashboardApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const unwrap = <T,>(response: { status: number; data: unknown }): T => {
  if (response.status === 403) {
    const data = response.data as { error?: { message?: string } };
    throw new DashboardApiError(
      data?.error?.message ?? '无权限访问该产品',
      403,
    );
  }
  return response.data as T;
};

const DASHBOARD_STALE_TIME = 60 * 1000;

const rangeParams = (range: DashboardRange): Record<string, string> => {
  const params: Record<string, string> = { start: range.start, end: range.end };
  if (range.platform && range.platform !== 'all') {
    params.platform = range.platform;
  }
  return params;
};

export const useDashboardMeta = (): { meta: DashboardMetaResponse | undefined; metaError: string | null } => {
  const query = useQuery<DashboardMetaResponse>({
    queryKey: ['dashboard-meta'],
    queryFn: async () =>
      unwrap<DashboardMetaResponse>(await axiosForBackend.get('/api/dashboard/meta')),
    staleTime: 5 * 60 * 1000,
  });
  useQueryProgress('dashboard-meta', query.isPending && query.fetchStatus !== 'idle');
  return { meta: query.data, metaError: query.error ? String(query.error.message) : null };
};

export const useDashboardHome = (range: DashboardRange) => {
  const query = useQuery<DashboardHomeResponse>({
    queryKey: ['dashboard-home', range.start, range.end, range.platform],
    queryFn: async () =>
      unwrap<DashboardHomeResponse>(
        await axiosForBackend.get('/api/dashboard/home', { params: rangeParams(range) }),
      ),
    enabled: Boolean(range.start && range.end),
    staleTime: DASHBOARD_STALE_TIME,
  });
  useQueryProgress(
    `dashboard-home|${range.start}|${range.end}|${range.platform}`,
    query.isPending && query.fetchStatus !== 'idle',
  );
  return query;
};

export const useGroupSummary = (
  category: string,
  range: DashboardRange,
  productId?: string,
) => {
  const query = useQuery<DashboardGroupSummaryResponse>({
    queryKey: [
      'dashboard-group-summary',
      category,
      range.start,
      range.end,
      range.platform,
      productId ?? '',
    ],
    queryFn: async () =>
      unwrap<DashboardGroupSummaryResponse>(
        await axiosForBackend.get('/api/dashboard/group/summary', {
          params: { ...rangeParams(range), category, ...(productId ? { productId } : {}) },
        }),
      ),
    enabled: Boolean(category) && Boolean(range.start && range.end),
    staleTime: DASHBOARD_STALE_TIME,
  });
  useQueryProgress(
    `dashboard-group-summary|${category}|${range.start}|${range.end}|${range.platform}|${productId ?? ''}`,
    query.isPending && query.fetchStatus !== 'idle',
  );
  return query;
};

export const useGroupTrends = (category: string, range: DashboardRange) => {
  const query = useQuery<DashboardGroupTrendsResponse>({
    queryKey: ['dashboard-group-trends', category, range.start, range.end, range.platform],
    queryFn: async () =>
      unwrap<DashboardGroupTrendsResponse>(
        await axiosForBackend.get('/api/dashboard/group/trends', {
          params: { ...rangeParams(range), category },
        }),
      ),
    enabled: Boolean(category) && Boolean(range.start && range.end),
    staleTime: DASHBOARD_STALE_TIME,
  });
  useQueryProgress(
    `dashboard-group-trends|${category}|${range.start}|${range.end}|${range.platform}`,
    query.isPending && query.fetchStatus !== 'idle',
  );
  return query;
};

export const useGroupAnswer = (category: string, attemptId: string) =>
  useQuery<DashboardAnswerDetail>({
    queryKey: ['dashboard-group-answer', category, attemptId],
    queryFn: async () =>
      unwrap<DashboardAnswerDetail>(
        await axiosForBackend.get(
          `/api/dashboard/group/answer/${encodeURIComponent(attemptId)}`,
          { params: { category } },
        ),
      ),
    enabled: Boolean(category) && Boolean(attemptId),
    retry: false,
  });

export const useGroupCollection = (category: string, range: DashboardRange) =>
  useQuery<DashboardCollectionResponse>({
    queryKey: ['dashboard-group-collection', category, range.start, range.end, range.platform],
    queryFn: async () =>
      unwrap<DashboardCollectionResponse>(
        await axiosForBackend.get('/api/dashboard/group/collection', {
          params: { ...rangeParams(range), category },
        }),
      ),
    enabled: Boolean(category) && Boolean(range.start && range.end),
  });

export const useGroupCitations = (category: string, range: DashboardRange) => {
  const query = useQuery<GeoCitationStatsResponse>({
    queryKey: ['dashboard-group-citations', category, range.start, range.end, range.platform],
    queryFn: async () =>
      unwrap<GeoCitationStatsResponse>(
        await axiosForBackend.get('/api/citation-stats', {
          params: { ...rangeParams(range), category },
        }),
      ),
    enabled: Boolean(category) && Boolean(range.start && range.end),
    staleTime: DASHBOARD_STALE_TIME,
  });
  useQueryProgress(
    `dashboard-group-citations|${category}|${range.start}|${range.end}|${range.platform}`,
    query.isPending && query.fetchStatus !== 'idle',
  );
  return query;
};
