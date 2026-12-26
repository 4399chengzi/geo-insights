import { useQuery } from '@tanstack/react-query';
import type { GeoProductItem, MetricDictionaryResponse } from '@shared/api.interface';
import { fetchMetricDictionary, fetchMetricProductGroups } from './api';

export const useMetricDictionary = (category: string, month: string) =>
  useQuery<MetricDictionaryResponse>({
    queryKey: ['metric-dictionary', category, month],
    queryFn: () =>
      fetchMetricDictionary({
        category: category || undefined,
        month: month || undefined,
      }),
    staleTime: 60_000,
  });

export const useMetricProductGroups = () =>
  useQuery<GeoProductItem[]>({
    queryKey: ['metric-product-groups'],
    queryFn: fetchMetricProductGroups,
    staleTime: 5 * 60_000,
  });
