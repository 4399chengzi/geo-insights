import type { GeoProductItem, MetricDicGroup, MetricDicItem } from '@shared/api.interface';

export const CARD_ID_PREFIX = 'metric-card-';

export interface HighlightPart {
  text: string;
  hit: boolean;
}

const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})/;

export const cardIdOf = (metricCode: string): string => `${CARD_ID_PREFIX}${metricCode}`;

export const toMonthKey = (dateText: string | null): string | null => {
  if (!dateText) return null;
  const matched = MONTH_KEY_PATTERN.exec(dateText);
  if (!matched) return null;
  return `${matched[1]}-${matched[2]}`;
};

export const buildMonthOptions = (product: GeoProductItem | null): string[] => {
  const startKey = toMonthKey(product?.dataStart ?? null);
  const endKey = toMonthKey(product?.dataEnd ?? null);
  if (!startKey || !endKey) return [];

  const startParts = startKey.split('-');
  const endParts = endKey.split('-');
  const startYear = Number(startParts[0]);
  const startMonth = Number(startParts[1]);
  let year = Number(endParts[0]);
  let month = Number(endParts[1]);

  const options: string[] = [];
  while (
    (year > startYear || (year === startYear && month >= startMonth)) &&
    options.length < 240
  ) {
    options.push(`${year}-${String(month).padStart(2, '0')}`);
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return options;
};

export const toMonthLabel = (month: string): string => {
  const parts = month.split('-');
  if (parts.length !== 2) return month;
  return `${parts[0]} 年 ${Number(parts[1])} 月`;
};

const matchesKeyword = (metric: MetricDicItem, keyword: string): boolean =>
  metric.metric_name.toLowerCase().includes(keyword) ||
  (metric.aliases ?? []).some((alias: string) => alias.toLowerCase().includes(keyword));

export const filterGroups = (
  groups: MetricDicGroup[],
  rawKeyword: string,
): MetricDicGroup[] => {
  const keyword = rawKeyword.trim().toLowerCase();
  if (!keyword) return groups;
  return groups
    .map((group: MetricDicGroup) => ({
      ...group,
      metrics: group.metrics.filter((metric: MetricDicItem) =>
        matchesKeyword(metric, keyword),
      ),
    }))
    .filter((group: MetricDicGroup) => group.metrics.length > 0);
};

export const splitHighlight = (text: string, rawKeyword: string): HighlightPart[] => {
  const keyword = rawKeyword.trim();
  if (!keyword) return [{ text, hit: false }];

  const lowerText = text.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  const parts: HighlightPart[] = [];
  let cursor = 0;
  let hitIndex = lowerText.indexOf(lowerKeyword, cursor);

  while (hitIndex !== -1) {
    if (hitIndex > cursor) {
      parts.push({ text: text.slice(cursor, hitIndex), hit: false });
    }
    parts.push({
      text: text.slice(hitIndex, hitIndex + lowerKeyword.length),
      hit: true,
    });
    cursor = hitIndex + lowerKeyword.length;
    hitIndex = lowerText.indexOf(lowerKeyword, cursor);
  }

  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), hit: false });
  }
  return parts.length > 0 ? parts : [{ text, hit: false }];
};

interface ApiErrorBody {
  response?: {
    data?: {
      error?: {
        message?: string;
        fieldErrors?: Record<string, string[]>;
      };
    };
  };
}

export const resolveErrorMessage = (error: unknown, fallback: string): string => {
  const body = (error as ApiErrorBody | null)?.response?.data?.error;
  if (body?.message) return body.message;
  const fieldErrors = body?.fieldErrors;
  if (fieldErrors) {
    const firstField = Object.values(fieldErrors)[0];
    if (firstField && firstField.length > 0) return firstField[0];
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};
