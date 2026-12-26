import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { logger } from '@lark-apaas/client-toolkit/logger';
import type {
  DevAnalyticsOverview,
  GeoDbTestResult,
  GeoDevAdvancedConfig,
  GeoDevDbConfig,
  GeoDevSettings,
  GeoIncrementalMigrationResult,
  GeoMigrationLog,
  GeoOperationLog,
  SaveGeoDevDbConfigRequest,
} from '@shared/api.interface';

export function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { error?: { message?: string } } } } | null;
  return err?.response?.data?.error?.message ?? fallback;
}

export async function getDevSettings(): Promise<GeoDevSettings> {
  const response = await axiosForBackend.get('/api/developer/settings');
  return response.data;
}

export async function saveDbConfig(
  body: SaveGeoDevDbConfigRequest
): Promise<GeoDevDbConfig> {
  const response = await axiosForBackend.put('/api/developer/settings/db', body);
  return response.data;
}

export async function saveAdvanced(
  body: GeoDevAdvancedConfig
): Promise<GeoDevAdvancedConfig> {
  const response = await axiosForBackend.put('/api/developer/settings/advanced', body);
  return response.data;
}

export async function testSourceConnection(): Promise<GeoDbTestResult> {
  const response = await axiosForBackend.post('/api/developer/db/test');
  return response.data;
}

export async function runIncrementalMigration(): Promise<GeoIncrementalMigrationResult> {
  const response = await axiosForBackend.post('/api/developer/migration/incremental');
  return response.data;
}

export async function getMigrationLogs(): Promise<GeoMigrationLog[]> {
  const response = await axiosForBackend.get('/api/developer/migration/logs');
  return response.data;
}

export async function fetchDevAccess(): Promise<boolean> {
  const response = await axiosForBackend.get('/api/developer/access');
  if (response.status === 403) return false;
  return Boolean(response.data?.allowed);
}

export async function getOperationLogs(limit: number): Promise<GeoOperationLog[]> {
  const response = await axiosForBackend.get(`/api/developer/operation-logs?limit=${limit}`);
  if (response.status === 403) return [];
  return response.data?.items ?? [];
}

export async function getAnalyticsOverview(days: number): Promise<DevAnalyticsOverview> {
  const response = await axiosForBackend.get(`/api/developer/analytics/overview?days=${days}`);
  if (response.status === 403) throw new Error('无权限访问报表概览');
  return response.data;
}

export function logDevError(action: string, error: unknown): void {
  logger.error(`开发者控制台 ${action} 失败`, error);
}
