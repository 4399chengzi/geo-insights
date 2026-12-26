import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  GeoPermissionRosterDoc,
  GeoPermissionRosterDraft,
  GeoPermissionRosterSaveRequest,
  GeoPermissionRosterSaveResult,
} from '@shared/api.interface';

/** 《GEO权限名单》飞书文档当前正文 */
export async function fetchPermissionRoster(): Promise<GeoPermissionRosterDoc> {
  const response = await axiosForBackend.get('/api/permissions/roster');
  return response.data;
}

/** 整篇替换《GEO权限名单》飞书文档正文 */
export async function savePermissionRoster(
  body: GeoPermissionRosterSaveRequest,
): Promise<GeoPermissionRosterSaveResult> {
  const response = await axiosForBackend.put('/api/permissions/roster', body);
  return response.data;
}

/** 按当前授权表生成名单草稿 */
export async function generatePermissionRoster(): Promise<GeoPermissionRosterDraft> {
  const response = await axiosForBackend.get('/api/permissions/roster/generated');
  return response.data;
}
