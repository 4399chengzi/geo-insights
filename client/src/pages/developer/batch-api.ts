import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  GeoAnalyzeStatusResponse,
  GeoBatchReanalyzeRequest,
  GeoBatchReanalyzeResponse,
} from '@shared/api.interface';

export const BATCH_DEFAULT_RANGE_DAYS = 30;

function shanghaiToday(): string {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function shiftIsoDate(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** 批量重新分析默认窗口：近 30 天（含今天） */
export function getDefaultBatchRange(): { start: string; end: string } {
  const end = shanghaiToday();
  return {
    start: shiftIsoDate(end, -(BATCH_DEFAULT_RANGE_DAYS - 1)),
    end,
  };
}

export async function startBatchReanalyze(
  body: GeoBatchReanalyzeRequest,
): Promise<GeoBatchReanalyzeResponse> {
  const response = await axiosForBackend.post(
    '/api/developer/batch-reanalyze',
    body,
  );
  return response.data;
}

export async function fetchAnalyzeStatus(
  category: string,
  window: { start: string; end: string },
): Promise<GeoAnalyzeStatusResponse> {
  const query = new URLSearchParams({
    category,
    startDate: window.start,
    endDate: window.end,
  });
  const response = await axiosForBackend.get(
    `/api/analyze/status?${query.toString()}`,
  );
  return response.data;
}
