/**
 * 数据看板色彩令牌（唯一来源）：全部取自 Material Design 3 色彩角色
 * （与 client/src/styles/m3.css 的 --md-* 一致）。
 *
 * 说明：echarts 走 canvas 渲染，`var(--md-*)` 在 canvas 上下文中无法解析，
 * 因此这里用与 m3.css 同值的字面色对齐；Tailwind 侧一律用 bg-md-* /
 * text-md-* / border-md-* 角色类，不在此重复取值。
 */
export const M3_TOKENS = {
  primary: '#c32837',
  onPrimary: '#ffffff',
  primaryContainer: '#ffdada',
  onPrimaryContainer: '#41000b',
  secondary: '#775652',
  secondaryContainer: '#ffdbd8',
  onSecondaryContainer: '#2c1513',
  tertiary: '#755b2e',
  tertiaryContainer: '#ffdea8',
  onTertiaryContainer: '#271900',
  error: '#ba1a1a',
  errorContainer: '#ffdad6',
  onErrorContainer: '#410002',
  success: '#2e6c3f',
  successContainer: '#b4f1bd',
  onSuccessContainer: '#00210a',
  warning: '#8a5300',
  warningContainer: '#ffddb6',
  onWarningContainer: '#2c1700',
  surface: '#fff8f7',
  onSurface: '#231919',
  surfaceVariant: '#f2dedd',
  onSurfaceVariant: '#534343',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#fff2f1',
  surfaceContainer: '#f9eceb',
  surfaceContainerHigh: '#f3e6e5',
  surfaceContainerHighest: '#eee0df',
  outline: '#837373',
  outlineVariant: '#d9c4c3',
  inverseSurface: '#392e2e',
  inverseOnSurface: '#ffedec',
} as const;

/**
 * 图表色板：primary #c32837 + 4 个 M3 协调色，
 * 后 5 位是同色相的高明度调（保持同一组合关系，让 10 个产品仍可区分）。
 */
const PRODUCT_PALETTE = [
  M3_TOKENS.primary,
  '#b98a2e',
  '#3f7c7a',
  '#4b6a8a',
  '#8c3a52',
  '#e06b74',
  '#d6ae5c',
  '#6ba5a1',
  '#7c9ab8',
  '#b2697f',
];

export const productColor = (id: string): string => {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) % PRODUCT_PALETTE.length;
  }
  return PRODUCT_PALETTE[hash];
};

export const ATTITUDE_COLORS = {
  positive: M3_TOKENS.success,
  neutral: M3_TOKENS.outline,
  negative: M3_TOKENS.error,
  mixed: M3_TOKENS.warning,
  unevaluated: M3_TOKENS.surfaceContainerHighest,
} as const;

export const ATTITUDE_LABELS = {
  positive: '正面',
  neutral: '中性',
  negative: '负面',
  mixed: '混合',
  unevaluated: '未判定',
} as const;

export const platformColor = (platform: string): string => {
  const map: Record<string, string> = {
    deepseek: '#4b6a8a',
    doubao: '#3f7c7a',
    qwen: '#8c3a52',
    yuanbao: '#b98a2e',
  };
  return map[platform] ?? M3_TOKENS.outline;
};

export const PLATFORM_LABELS: Record<string, string> = {
  deepseek: 'DeepSeek',
  doubao: '豆包',
  qwen: '通义千问',
  yuanbao: '腾讯元宝',
};

export const platformLabel = (platform: string): string =>
  PLATFORM_LABELS[platform] ?? platform;

export const JOURNEY_ORDER = ['认知', '比较', '决策', '使用'];

/** 图表浮层（tooltip）：surface-container 底 + elevation-2 + 形状 xs */
export const DASHBOARD_TOKENS = {
  panel: M3_TOKENS.surfaceContainer,
  border: 'transparent',
  ink: M3_TOKENS.onSurface,
  muted: M3_TOKENS.onSurfaceVariant,
} as const;

/** tooltip 额外样式：M3 形状 xs + 层级 2（不用毛玻璃/大圆角） */
export const CHART_TOOLTIP_CSS =
  'border:none;border-radius:4px;padding:8px 12px;box-shadow:var(--md-elevation-2);';

export const CHART_AXIS_STYLE = {
  axisLabel: M3_TOKENS.onSurfaceVariant,
  axisLine: M3_TOKENS.outlineVariant,
  splitLine: M3_TOKENS.outlineVariant,
} as const;
