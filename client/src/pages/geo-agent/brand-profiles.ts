import type { GeoAnalyzeProfile } from '@shared/api.interface';
import { normalizeCategoryKey } from './report-profiles';

export const BRAND_PROFILES: Record<string, GeoAnalyzeProfile> = {};

export function lookupBrandProfile(category: string): GeoAnalyzeProfile | null {
  const key = normalizeCategoryKey(category);
  if (!key) return null;
  const matched = Object.keys(BRAND_PROFILES).find((name: string): boolean =>
    normalizeCategoryKey(name) === key
  );
  return matched ? BRAND_PROFILES[matched] : null;
}

export function mergeBrandProfile(
  profile: GeoAnalyzeProfile | null | undefined
): GeoAnalyzeProfile {
  const source = profile ?? null;
  const base = lookupBrandProfile(source?.category ?? '') ?? null;
  const pick = (key: keyof GeoAnalyzeProfile): string =>
    String(source?.[key] ?? '').trim() || String(base?.[key] ?? '').trim();
  return {
    category: source?.category ?? base?.category ?? '',
    brandName: pick('brandName'),
    commonName: pick('commonName'),
    productCategory: pick('productCategory'),
    indication: pick('indication'),
    dosage: pick('dosage'),
    manufacturer: pick('manufacturer'),
    features: pick('features'),
    sources: pick('sources'),
  };
}
