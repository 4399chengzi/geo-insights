import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { logger } from '@lark-apaas/client-toolkit/logger';
import type {
  AppAnalyticsTrackRequest,
  AppAnalyticsTrackResponse,
} from '@shared/api.interface';

/** 路由切换时上报一次页面访问，报表概览据此按日统计活跃用户与页面访问 */
export function usePageViewTracker(): void {
  const { pathname } = useLocation();

  useEffect(() => {
    const body: AppAnalyticsTrackRequest = { page: pathname };
    void axiosForBackend
      .post<AppAnalyticsTrackResponse>('/api/app-analytics/track', body)
      .catch((error: unknown) => {
        logger.warn('页面访问埋点上报失败', error);
      });
  }, [pathname]);
}
