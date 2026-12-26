import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  GeoOnboardExecuteResult,
  GeoOnboardOptions,
  GeoOnboardPreviewRequest,
  GeoOnboardPreviewResult,
  GeoOnboardRecognizeRequest,
  GeoOnboardRecognizeResult,
} from '@shared/api.interface';

export async function fetchOnboardOptions(): Promise<GeoOnboardOptions> {
  const response = await axiosForBackend.get('/api/developer/product-onboard/options');
  return response.data;
}

export async function previewOnboard(body: GeoOnboardPreviewRequest): Promise<GeoOnboardPreviewResult> {
  const response = await axiosForBackend.post('/api/developer/product-onboard/preview', body);
  return response.data;
}

export async function executeOnboard(token: string): Promise<GeoOnboardExecuteResult> {
  const response = await axiosForBackend.post('/api/developer/product-onboard/execute', { token });
  return response.data;
}

export async function recognizeOnboard(body: GeoOnboardRecognizeRequest): Promise<GeoOnboardRecognizeResult> {
  const response = await axiosForBackend.post('/api/developer/product-onboard/recognize', body, {
    timeout: 120_000,
  });
  return response.data;
}
