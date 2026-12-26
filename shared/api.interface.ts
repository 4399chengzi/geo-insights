/* 前后端共享的类型写在这里 */

// ===== GEO 报告系统 =====

export interface GeoDataStatus {
  ok: boolean;
  productCount: number;
  concernCount: number;
  windowStart: string | null;
  windowEnd: string | null;
  latestRunAt: string | null;
  latestRunStatus: string | null;
}

export interface GeoProductItem {
  name: string;
  activeName: string | null;
  description: string | null;
  dataStart: string | null;
  dataEnd: string | null;
}

export interface GeoPlatformMetric {
  platform: string;
  mentionCount: number;
  validAnswerCount: number;
}

export interface GeoAttitudeMetric {
  positive: number;
  neutral: number;
  negative: number;
  mixed: number;
  evaluable: number;
}

export interface GeoRatioMetric {
  numerator: number;
  denominator: number;
}

export interface GeoOverview {
  productName: string;
  matchedProductNames: string[];
  window: { start: string; end: string };
  voice: GeoRatioMetric;
  mentionRate: GeoRatioMetric;
  top3Coverage: GeoRatioMetric;
  firstRankCoverage: GeoRatioMetric;
  recommendation: GeoRatioMetric;
  winRate: GeoRatioMetric;
  attitude: GeoAttitudeMetric;
  opportunity: GeoRatioMetric;
  platforms: GeoPlatformMetric[];
}

export interface GeoTrendPoint {
  statDate: string;
  mentionCount: number;
  validAnswerCount: number;
  top3Count: number;
  recommendCount: number;
}

export interface GeoCompetitorItem {
  productName: string;
  mentionCount: number;
  validAnswerCount: number;
}

export interface GeoReportBrief {
  productName: string;
  matchedProductNames: string[];
  window: { start: string; end: string };
  overview: GeoOverview;
  trend: GeoTrendPoint[];
  competitors: GeoCompetitorItem[];
}

export interface GeoGeneratedReportMeta {
  id: string;
  productName: string;
  windowStart: string;
  windowEnd: string;
  createdAt: string;
}

export interface SaveGeoGeneratedReportRequest {
  productName: string;
  windowStart: string;
  windowEnd: string;
  html: string;
  model: string;
}

export interface SaveGeoGeneratedReportResponse {
  id: string;
}

export interface LatestGeoGeneratedReport {
  meta: GeoGeneratedReportMeta;
  html: string;
}

// ===== 报告访问权限 =====

/** 报告业务组的权威清单，前后端共用 */
export const GEO_REPORT_CATEGORIES = [
  '示例组A',
  '示例组B',
  '示例组C',
  '示例组D',
  '示例组E',
  '示例组F',
  '示例组G',
  '示例组H',
] as const;

export type GeoReportCategory = (typeof GEO_REPORT_CATEGORIES)[number];

/** 单个产品组的访问配置：viewers 可查看；editors 可编辑报告与重新分析（编辑权自动含查看权） */
export interface GeoCategoryAccess {
  viewers: string[];
  editors: string[];
}

/**
 * 报告访问权限配置：leaders 可见全部产品并可编辑；
 * products 按报告组配置可查看/可编辑人员（妙搭 user_id）。
 * 配置后组内可查看人员默认只读，需单独勾选才可编辑。
 */
export interface GeoReportAccessConfig {
  leaders: string[];
  products: Record<string, GeoCategoryAccess>;
}

/** 当前用户可见的报告组名列表、可编辑的组名列表、逐组权限级别与权限管理员标记 */
export interface GeoReportAccessView {
  categories: string[];
  editableCategories: string[];
  /** 逐组最低权限级别，仅包含可见组 */
  levels: Record<string, ResolvedAccess>;
  /** 是否权限管理员（系统管理员或 permission_admins 名单） */
  isPermissionAdmin: boolean;
}

// ===== 两级权限 + 两种范围（新权限模型） =====

/** 权限级别：EDIT_ANALYZE ⊇ VIEW（继承关系，非两个独立开关） */
export const PERMISSION_ACCESS_LEVELS = ['VIEW', 'EDIT_ANALYZE'] as const;
export type PermissionAccessLevel = (typeof PERMISSION_ACCESS_LEVELS)[number];
export const isPermissionAccessLevel = (v: string): v is PermissionAccessLevel =>
  (PERMISSION_ACCESS_LEVELS as readonly string[]).includes(v);
export const PERMISSION_ACCESS_LEVEL_LABELS: Record<PermissionAccessLevel, string> = {
  VIEW: '仅查看',
  EDIT_ANALYZE: '编辑与分析',
};

/** 授权范围：单产品（product_id 必填）/ 全产品（product_id 为 null） */
export const PERMISSION_SCOPES = ['PRODUCT', 'ALL_PRODUCTS'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];
export const isPermissionScope = (v: string): v is PermissionScope =>
  (PERMISSION_SCOPES as readonly string[]).includes(v);
export const PERMISSION_SCOPE_LABELS: Record<PermissionScope, string> = {
  PRODUCT: '单产品',
  ALL_PRODUCTS: '全产品',
};

/** 鉴权结果：NONE=无权限；大小顺序 NONE < VIEW < EDIT_ANALYZE */
export type ResolvedAccess = PermissionAccessLevel | 'NONE';
export const ACCESS_LEVEL_ORDER: Record<ResolvedAccess, number> = {
  NONE: 0,
  VIEW: 1,
  EDIT_ANALYZE: 2,
};
export const accessAtLeast = (
  actual: ResolvedAccess,
  required: PermissionAccessLevel,
): boolean => ACCESS_LEVEL_ORDER[actual] >= ACCESS_LEVEL_ORDER[required];

/** 授权记录（geo_permission_grants 行，后端唯一授权存储） */
export interface GeoPermissionGrant {
  id: string;
  userId: string;
  scope: PermissionScope;
  productId: string | null;
  accessLevel: PermissionAccessLevel;
  grantedBy: string | null;
  grantedAt: string;
}

export const GEO_PERMISSION_CHANGE_ACTIONS = [
  'grant',
  'change',
  'revoke',
  'copy',
  'bulk_upgrade',
  'remove_user',
  'migrate',
] as const;
export type GeoPermissionChangeAction = (typeof GEO_PERMISSION_CHANGE_ACTIONS)[number];
export const GEO_PERMISSION_CHANGE_ACTION_LABELS: Record<GeoPermissionChangeAction, string> = {
  grant: '新增授权',
  change: '调整级别',
  revoke: '移除授权',
  copy: '复制到产品',
  bulk_upgrade: '批量升级',
  remove_user: '离职移除',
  migrate: '历史迁移',
};

/** 权限变更记录（谁、何时、把谁的什么权限从 X 改成 Y） */
export interface GeoPermissionChange {
  id: string;
  operatorUserId: string;
  targetUserId: string;
  scope: PermissionScope;
  productId: string | null;
  oldLevel: PermissionAccessLevel | null;
  newLevel: PermissionAccessLevel | null;
  action: GeoPermissionChangeAction;
  createdAt: string;
}

export interface GeoPermissionGrantRequest {
  userId: string;
  scope: PermissionScope;
  productId: string | null;
  accessLevel: PermissionAccessLevel;
}

export interface GeoPermissionRevokeRequest {
  userId: string;
  scope: PermissionScope;
  /** scope=PRODUCT 时必填，ALL_PRODUCTS 时不传 */
  productId?: string | null;
}

/** 复制当前产品人员与级别到多个目标产品（同名成员取较高等级） */
export interface GeoPermissionCopyRequest {
  fromProduct: string;
  toProducts: string[];
}

/** 批量升级：把勾选成员一键设为 EDIT_ANALYZE */
export interface GeoPermissionBulkUpgradeRequest {
  userIds: string[];
  scope: PermissionScope;
  /** scope=PRODUCT 时必填，ALL_PRODUCTS 时不传 */
  productId?: string | null;
}

/** 离职一键移除：从所有授权记录（含 ALL_PRODUCTS）中删除 */
export interface GeoPermissionRemoveUserRequest {
  userId: string;
}

/** 按产品查看的行：inherited=true 表示继承自全产品授权，行内只读 */
export interface GeoProductAccessRow {
  userId: string;
  scope: PermissionScope;
  productId: string | null;
  accessLevel: PermissionAccessLevel;
  inherited: boolean;
  grantedAt: string;
}

export interface GeoProductPermissionResponse {
  items: GeoProductAccessRow[];
}

/** 按人员查看：一个人能访问的全部产品及级别（全产品授权单列） */
export interface GeoUserAccessItem {
  scope: PermissionScope;
  productId: string | null;
  accessLevel: PermissionAccessLevel;
  grantedAt: string;
}

export interface GeoUserPermissionResponse {
  userId: string;
  items: GeoUserAccessItem[];
}

export interface GeoPermissionChangesResponse {
  items: GeoPermissionChange[];
}

export interface GeoPermissionMutationResult {
  affected: number;
}

export interface GeoPermissionMigrateResult {
  inserted: number;
  skipped: number;
}

// ===== 权限名单（《GEO权限名单》飞书文档） =====

/** 《GEO权限名单》文档当前正文；content 为行文本，`- ` 开头的行是列表项，空行保存时忽略 */
export interface GeoPermissionRosterDoc {
  docUrl: string;
  title: string;
  content: string;
  revisionId: number | null;
  fetchedAt: string;
}

/** 按当前授权自动生成的名单草稿 */
export interface GeoPermissionRosterDraft {
  content: string;
}

export interface GeoPermissionRosterSaveRequest {
  content: string;
}

export interface GeoPermissionRosterSaveResult {
  savedAt: string;
  blockCount: number;
  revisionId: number | null;
}

// ===== 操作审计日志 =====

export const GEO_OPERATION_ACTIONS = [
  'save_access',
  'reanalyze',
  'edit_report',
  'generate_report',
  'backfill_intros',
] as const;
export type GeoOperationLogAction = (typeof GEO_OPERATION_ACTIONS)[number];

export const GEO_OPERATION_ACTION_LABELS: Record<GeoOperationLogAction, string> = {
  save_access: '保存权限配置',
  reanalyze: '启动重新分析',
  edit_report: '保存报告编辑',
  generate_report: 'AI 报告落库',
  backfill_intros: '补全章节开篇',
};

export interface GeoOperationLog {
  id: string;
  userId: string;
  userName: string;
  action: GeoOperationLogAction;
  category: string | null;
  detail: string | null;
  createdAt: string;
}

export interface GeoOperationLogResponse {
  items: GeoOperationLog[];
}

// ===== 开发者控制台 =====

export interface GeoDevDbConfig {
  host: string;
  port: number;
  user: string;
  database: string;
  passwordSet: boolean;
}

export interface GeoDevAdvancedConfig {
  autoRun: boolean;
  useCache: boolean;
}

export interface GeoDevSettings {
  db: GeoDevDbConfig;
  advanced: GeoDevAdvancedConfig;
  promptUpdatedAt: string | null;
  promptCustomized: boolean;
}

export interface GeoDevAccess {
  allowed: boolean;
}

export interface SaveGeoDevDbConfigRequest {
  host: string;
  port: number;
  user: string;
  database: string;
  password?: string;
}

export interface SaveGeoDevAdvancedConfigRequest {
  autoRun: boolean;
  useCache: boolean;
}

export interface GeoPromptTemplate {
  content: string;
  customized: boolean;
  updatedAt: string | null;
}

export interface GeoSourceTableInfo {
  name: string;
  rows: number;
}

export interface GeoDbTestResult {
  ok: boolean;
  message: string;
  tables: GeoSourceTableInfo[];
}

export interface GeoMigrationTableResult {
  table: string;
  ok: boolean;
  rows: number;
  dates?: string[];
  message: string;
}

export interface GeoIncrementalMigrationResult {
  ok: boolean;
  trigger: 'manual' | 'cron';
  message: string;
  startedAt: string;
  durationMs: number;
  insertedRows: number;
  /** 本次清理的 45 天外旧数据行数 */
  cleanedRows: number;
  /** 数据保留起点（YYYY-MM-DD），早于该日期的数据会被清理 */
  keepFrom: string;
  /** 迁移是否已全部完成；false 表示本次只推进了一段，进度已保存并会自动续跑 */
  completed: boolean;
  /** 未完成时是否已保存断点、可继续迁移 */
  resumable: boolean;
  /** 迁移会话 id：同一个会话跨多次调用共享同一份断点 */
  sessionId: string;
  /** 本次调用内实际执行的续跑段数 */
  segments: number;
  factTables: GeoMigrationTableResult[];
  runTables: GeoMigrationTableResult[];
  dimTables: GeoMigrationTableResult[];
}

export interface GeoMigrationLog {
  id: string;
  sourceLabel: string;
  tables: string[];
  totalRows: number;
  ok: boolean;
  message: string;
  createdAt: string;
}

// ===== 导入产品（关注点与采集计划初始化） =====

/** 关注点类型 → 指标短名（前端展示用；与源库 concerns.type 对应） */
export const GEO_CONCERN_TYPE_LABELS: Record<number, string> = {
  0: '产品提及率',
  1: '问题覆盖率',
  2: '跨平台覆盖度',
  3: '竞品提及率差',
  5: '主题／意图提及率',
  6: '明确推荐率',
  7: '有条件平均排名',
  8: 'Top-3 推荐覆盖率',
  9: '首位推荐覆盖率',
  10: '推荐对比胜率',
  11: '未覆盖机会清单',
  16: '产品态度分布',
};

export interface GeoOnboardProductOption {
  id: string;
  name: string;
  status: number;
}

export interface GeoOnboardPromptOption {
  id: string;
  text: string;
  status: number;
  version: number;
}

export interface GeoOnboardOptions {
  products: GeoOnboardProductOption[];
  prompts: GeoOnboardPromptOption[];
}

export interface GeoOnboardPreviewRequest {
  /** 模板产品名，复制它的关注点口径，默认示例组G口服液 */
  templateProduct: string;
  /** 主产品名，与源库 products.name 完全一致 */
  mainProduct: string;
  /** 竞品名数组，与源库 products.name 完全一致 */
  competitors: string[];
  /** 问题 id 数组（从 options 列表选择） */
  promptIds: string[];
  /** 计划名，默认按主产品名去剂型后缀生成 */
  planName: string;
}

export interface GeoOnboardConcernPlanItem {
  name: string;
  type: number;
  metricConfig: string;
  /** type 3/10 对比的竞品名 */
  competitorName?: string;
}

export interface GeoOnboardPreviewResult {
  ok: boolean;
  message: string;
  database: string;
  templateProduct: string;
  planName: string;
  /** 北京时间 HH:MM:SS */
  planTimeBeijing: string;
  /** UTC 时间字面量 */
  planNextRunAt: string;
  planExists: boolean;
  planPromptsToLink: number;
  concernsToCreate: GeoOnboardConcernPlanItem[];
  /** 幂等判重后跳过的关注点名 */
  skippedExisting: string[];
  /** 模板中与产品强绑定、不支持的类型说明 */
  skippedTemplateTypes: string[];
  /** 源库中查不到的产品名（主产品/竞品） */
  missingProducts: string[];
  /** 源库中查不到或已归档的问题 id */
  missingPrompts: string[];
  promptCount: number;
  sqlCount: number;
  /** 确认写入凭据，5 分钟内一次性有效 */
  confirmToken: string;
}

export interface GeoOnboardExecuteRequest {
  token: string;
}

export interface GeoOnboardExecuteResult {
  ok: boolean;
  message: string;
  concerns: number;
  concernVersions: number;
  concernLogs: number;
  concernPrompts: number;
  plans: number;
  planPrompts: number;
}

// ===== 导入产品·智能识别（上传 Excel → AI 匹配源库） =====

/** 用户上传 Excel「导入数据」表中提取的产品行（只保留识别需要的列） */
export interface GeoOnboardRecognizeProductRow {
  /** 公司名称 */
  company?: string;
  /** 公司类型标注：自有 / 竞品 */
  companyType?: string;
  /** 品牌名称 */
  brandName?: string;
  /** 产品名称 */
  productName?: string;
  /** 产品别名 */
  productAliases?: string;
}

export interface GeoOnboardRecognizeRequest {
  /** 产品 Excel 提取的产品行 */
  productRows: GeoOnboardRecognizeProductRow[];
  /** 问题 Excel 提取的问题正文 */
  questions: string[];
}

/** AI 识别结果：产品名/问题 id 均已校验存在于源库候选集合内 */
export interface GeoOnboardRecognizeResult {
  ok: boolean;
  message: string;
  /** 主产品名（源库完整产品名） */
  mainProduct: string;
  mainProductBrand: string;
  planName: string;
  /** 竞品名列表（源库完整产品名） */
  competitors: string[];
  /** 用户文件中标注竞品但源库找不到的名称 */
  competitorUnmatched: string[];
  /** 匹配到的源库问题 id */
  promptIds: string[];
  /** 用户问题清单中源库找不到匹配的问题正文 */
  questionUnmatched: string[];
  /** AI 返回但不在源库候选集内、被丢弃的编造项 */
  droppedInvalid: string[];
}

// ===== 重新分析（固定模板报告） =====

export const GEO_METRIC_KEYS = [
  'brandMentionRate',
  'concernCoverageRate',
  'crossPlatformCoverage',
  'recommendRate',
  'conditionalAvgRank',
  'top3CoverageRate',
  'firstRankRate',
  'competitorMentionGap',
  'voiceShare',
  'recommendWinRate',
  'sourceDistribution',
  'attitudeDistribution',
  'opportunityList',
] as const;

export type GeoMetricKey = (typeof GEO_METRIC_KEYS)[number];

export const GEO_METRIC_LABELS: Record<GeoMetricKey, string> = {
  brandMentionRate: '品牌提及率',
  concernCoverageRate: '问题覆盖率',
  crossPlatformCoverage: '跨平台覆盖度',
  recommendRate: '明确推荐率',
  conditionalAvgRank: '有条件平均排名',
  top3CoverageRate: 'Top-3推荐覆盖率',
  firstRankRate: '首位推荐覆盖率',
  competitorMentionGap: '竞品提及率差',
  voiceShare: '监测品牌声量份额',
  recommendWinRate: '推荐对比胜率',
  sourceDistribution: '引用来源分布',
  attitudeDistribution: '品牌态度分布',
  opportunityList: '未覆盖机会清单',
};

export type GeoMetricGroup =
  | '品牌可见度'
  | '推荐与位置'
  | '竞品与声量份额'
  | '来源、认知与机会';

export interface GeoAnalyzeMetric {
  key: GeoMetricKey;
  label: string;
  group: GeoMetricGroup;
  valueText: string;
  numerator: number | null;
  denominator: number | null;
  note: string;
}

export interface GeoCitationPageDetail {
  url: string;
  title: string;
  platforms: string[];
  count: number;
}

export interface GeoSourceDistributionItem {
  domain: string;
  label: string;
  count: number;
  share: number;
  isOther?: boolean;
  details?: GeoCitationPageDetail[];
}

export interface GeoAttitudeDistribution {
  positive: number;
  neutral: number;
  negative: number;
  mixed: number;
  evaluable: number;
  rates: { positive: number; neutral: number; negative: number; mixed: number };
}

export interface GeoCitationStatsResponse {
  category: string;
  window: { start: string; end: string };
  citationTotal: number;
  items: GeoSourceDistributionItem[];
}

export interface GeoAnalyzeCompetitorRow {
  name: string;
  company: string;
  brandMentionRate: number;
  voiceShare: number;
  recommendRate: number;
  top3CoverageRate: number;
  concernCoverageRate: number;
  positiveAttitudeRate: number;
  own: boolean;
}

export interface GeoAnalyzeOpportunity {
  concern: string;
  platform: string;
  opportunityCount: number;
  validAnswerCount: number;
}

export interface GeoAnalyzeProfile {
  category: string;
  brandName: string;
  commonName: string;
  productCategory: string;
  indication: string;
  dosage: string;
  manufacturer: string;
  features: string;
  sources: string;
}

export interface GeoConcernSample {
  name: string;
  concernType: string;
}

/** facts 结构口径版本：统计口径变化时自增，旧缓存报告视为过期 */
export const GEO_FACTS_CALIBER_VERSION = 2;

export interface GeoFacts {
  category: string;
  month: string;
  monthLabel: string;
  caliberVersion: number;
  citationTotal: number;
  window: { start: string; end: string };
  productNames: string[];
  profile: GeoAnalyzeProfile;
  heroMetrics: GeoAnalyzeMetric[];
  metrics: GeoAnalyzeMetric[];
  sourceDistribution: GeoSourceDistributionItem[];
  attitudeDistribution: GeoAttitudeDistribution;
  competitors: GeoAnalyzeCompetitorRow[];
  opportunities: GeoAnalyzeOpportunity[];
  concernSamples: GeoConcernSample[];
}

export interface GeoCoreJudgment {
  conclusion: string;
  dataBasis: string;
  businessImpact: string;
  action: string;
}

export type GeoIssuePriority = 'P0' | 'P1' | 'P2';
export type GeoIssueTimeline = '立即' | '30天内' | '90天内';

/** 真实回答摘录：answerId 必须来自数据库真实回答记录，text 为原文连续片段（保留完整句子，删节用……） */
export interface GeoIssueQuote {
  answerId: string;
  text: string;
  platform: string;
  /** 旧缓存兼容字段，新结构不再生成、不渲染 */
  question?: string;
  /** 证据说明，渲染为「—— 平台名 · source」 */
  source: string;
}

export interface GeoIssueAction {
  when: GeoIssueTimeline;
  steps: string[];
}

/** 候选真实回答（后端从 geo_answer_texts 取样，供模型选择摘录，不落缓存） */
export interface GeoQuoteCandidate {
  answerId: string;
  platform: string;
  question: string;
  answer: string;
}

export interface GeoIssue {
  priority: GeoIssuePriority;
  /** 概括业务矛盾的问题标题（不是指标名） */
  title: string;
  /** 加粗的一句话判断 */
  summary?: string;
  /** 150-230 字完整分析段落 */
  detail?: string;
  /** detail 中需高亮的数值片段，逐字来自 detail */
  highlights?: string[];
  /** 真实回答摘录，0-2 条；无合适原文时为空数组 */
  quotes?: GeoIssueQuote[];
  /** 影响分条（影响一/二/三由渲染层编号），2-3 条 */
  harms?: string[];
  /** 处置建议：时间并入标题渲染 */
  action?: GeoIssueAction;
  /** 以下为旧缓存兼容字段，重新分析后不再生成 */
  definition?: string;
  dataEvidence?: string;
  answerEvidence?: string;
  businessImpacts?: string[];
  timeline?: GeoIssueTimeline;
  actions?: string[];
}

export interface GeoSourceMatrixRow {
  layer: string;
  current: string;
  quality: string;
  level: '高' | '中' | '低';
}

export interface GeoAiAnswerAssessmentRow {
  intentType: string;
  sampleQuestion: string;
  assessedAnswer: string;
  risk: string;
}

export interface GeoCompetitorInsight {
  competitor: string;
  company: string;
  typeInfo: string;
  contentThickness: string;
  weaknessOpportunity: string;
}

export type GeoPhaseName =
  | '第一阶段：立即行动'
  | '第二阶段：系统建设'
  | '第三阶段：规模化与复测';

export interface GeoPhase {
  phase: GeoPhaseName;
  window: string;
  goal: string;
  actions: string[];
  metrics: string;
}

export interface GeoRiskRow {
  name: string;
  description: string;
  control: string;
}

export type GeoMechanismName =
  | '数据与口径复核机制'
  | '内容与信源运营机制'
  | '医学与合规审核机制';

export interface GeoMechanismRow {
  name: GeoMechanismName;
  description: string;
}

export interface GeoAnalysis {
  /** 03 指标全景开篇分析：本期整体表现，约 180-260 字；旧缓存可能缺失 */
  metricPanoramaIntro?: string;
  /** 04 GEO 现状诊断开篇分析：恰好 2 段，合计约 250-350 字；旧缓存可能缺失 */
  geoDiagnosisIntro?: string[];
  coreJudgments: GeoCoreJudgment[];
  issues: GeoIssue[];
  sourceMatrix: GeoSourceMatrixRow[];
  aiAnswerAssessment: GeoAiAnswerAssessmentRow[];
  competitorInsights: GeoCompetitorInsight[];
  positioningConclusion: string;
  phases: GeoPhase[];
  risks: GeoRiskRow[];
  mechanisms: GeoMechanismRow[];
}

export interface GeoAnalyzeMeta {
  category: string;
  month: string;
  window: { start: string; end: string };
  generatedAt: string;
  model: string;
  cacheVersion: string;
  reportVersion: number;
}

export interface GeoAnalyzeRequest {
  category: string;
  month: string;
  force: boolean;
  /** 自定义分析窗口起止日期（YYYY-MM-DD），缺省按 month 整月范围计算 */
  startDate?: string;
  endDate?: string;
  manualHtml?: string;
}

export type GeoTaskStatus = 'idle' | 'running' | 'failed';

export interface GeoAnalyzeStartResponse {
  taskStatus: GeoTaskStatus;
  reportVersion: number | null;
  message: string;
  /** 实际分析窗口（已按监测数据边界截断），前端据此轮询与展示 */
  window?: { start: string; end: string } | null;
}

export interface GeoAnalyzeStatusResponse {
  taskStatus: GeoTaskStatus;
  ready: boolean;
  reportVersion: number | null;
  generatedAt: string | null;
  error: string | null;
}

export interface GeoBatchReanalyzeRequest {
  /** 业务组名（GEO_REPORT_CATEGORIES） */
  categories: string[];
  /** 可选分析范围起始日 YYYY-MM-DD；留空时默认近 30 天（含今天，按各组监测数据边界截断） */
  startDate?: string;
  /** 可选分析范围结束日 YYYY-MM-DD；与 startDate 必须同时提供 */
  endDate?: string;
}

export interface GeoBatchReanalyzeItem {
  category: string;
  /** 实际分析窗口（已按监测数据边界截断）；该组无数据时为 null */
  window: { start: string; end: string } | null;
  skipped: boolean;
  reason: string | null;
}

export interface GeoBatchReanalyzeResponse {
  items: GeoBatchReanalyzeItem[];
  message: string;
}

export interface GeoAnalyzeReportResponse {
  facts: GeoFacts;
  analysis: GeoAnalysis;
  meta: GeoAnalyzeMeta;
}

export interface GeoAnalyzeIntroBackfillResponse {
  /** 03 指标全景开篇分析；本次未生成或正在生成中时为 null */
  metricPanoramaIntro: string | null;
  /** 04 GEO 现状诊断开篇分析两段；本次未生成或正在生成中时为 null */
  geoDiagnosisIntro: string[] | null;
}

// ===== GEO 指标数据字典 =====

export const METRIC_DIC_CODES = [
  'brand_mention_rate',
  'question_coverage',
  'platform_coverage',
  'explicit_recommendation_rate',
  'conditional_average_rank',
  'top3_recommendation_coverage',
  'first_rank_coverage',
  'competitor_mention_gap',
  'monitored_brand_voice_share',
  'recommendation_win_rate',
  'citation_source_distribution',
  'brand_attitude_distribution',
  'uncovered_opportunity_list',
] as const;

export type MetricDicCode = (typeof METRIC_DIC_CODES)[number];

export const isMetricDicCode = (v: string): v is MetricDicCode =>
  (METRIC_DIC_CODES as readonly string[]).includes(v);

export interface MetricDicExample {
  text: string;
  available: boolean;
}

export interface MetricDicItem {
  metric_code: MetricDicCode;
  metric_name: string;
  aliases: string[];
  group_no: number;
  group_name: string;
  priority: 'P0' | 'P1';
  plain_definition: string;
  definition: string;
  business_value: string;
  formula: string;
  example: MetricDicExample;
}

export interface MetricDicGroup {
  group_no: number;
  group_name: string;
  metrics: MetricDicItem[];
}

export interface MetricDictionaryResponse {
  groups: MetricDicGroup[];
}

// ===== 下一步计划（按月覆盖存储） =====

/** 计划归属月 = 填写时自然月（Asia/Shanghai，YYYY-MM）；同月重复保存整条覆盖，不同月各自独立；重新分析时按分析窗口月份 M 注入 M-1 的计划供 AI 结合 */
export interface GeoNextPlan {
  category: string;
  planMonth: string;
  content: string | null;
  updatedAt: string | null;
}

export interface SaveNextPlanRequest {
  category: string;
  content: string;
}

// ===== 数据看板（dashboard，只读应用 PG，不连源库） =====

export interface DashboardWindow {
  start: string;
  end: string;
}

export interface DashboardGroupProduct {
  productId: string;
  productName: string;
}

export interface DashboardGroup {
  category: string;
  products: DashboardGroupProduct[];
}

/** 趋势点：提及率类（分子=提及数，分母=有效回答数） */
export interface DashboardMentionPoint {
  date: string;
  mentionCount: number;
  validCount: number;
}

/** 趋势点：通用比例（Top3/首位/推荐/胜率） */
export interface DashboardRatioPoint {
  date: string;
  numerator: number;
  denominator: number;
}

/** 趋势点：跨平台覆盖度 */
export interface DashboardPlatformPoint {
  date: string;
  platformTotal: number;
  platformSampled: number;
  platformMentioned: number;
}

/** 趋势点：平均排名（rankSum/rankedCount） */
export interface DashboardRankPoint {
  date: string;
  rankSum: number;
  rankedCount: number;
}

/** GET /api/dashboard/meta：导航元信息（可见分组+组内产品+平台清单+数据窗口） */
export interface DashboardMetaResponse {
  window: DashboardWindow;
  platforms: string[];
  groups: DashboardGroup[];
}

/** GET /api/dashboard/home：首页三视图（产品=可见分组的组内产品并集） */
export interface DashboardHomeProduct {
  productId: string;
  productName: string;
  category: string;
  hasSample: boolean;
  mentionCount: number;
  validCount: number;
  recommendedCount: number;
  /** 提及率按日序列（窗口内逐日，缺样本日不产生点） */
  trend: DashboardMentionPoint[];
}

/** 首页热力矩阵：产品×平台 提及与推荐计数（筛选窗口内，platform 筛选时仅返回该平台） */
export interface DashboardPlatformMatrixCell {
  productId: string;
  platform: string;
  mentionCount: number;
  validCount: number;
  /** 明确推荐率分子（recommendedCount / recommendedValidCount） */
  recommendedCount: number;
  recommendedValidCount: number;
}

export interface DashboardHomeResponse {
  window: DashboardWindow;
  products: DashboardHomeProduct[];
  /** 实际接入平台清单 */
  allPlatforms: string[];
  /** 产品×平台热力矩阵（提及率与明确推荐率两口径） */
  platformMatrix: DashboardPlatformMatrixCell[];
}

/** 02 问题覆盖明细行 */
export interface DashboardCoverageItem {
  promptId: string;
  promptText: string;
  covered: boolean;
  mentionCount: number;
  validCount: number;
}

/** 03 单平台状态 */
export interface DashboardPlatformStatus {
  platform: string;
  sampled: boolean;
  mentioned: boolean;
  mentionCount: number;
  validCount: number;
}

/** 11 态度分布汇总 */
export interface DashboardAttitudeSummary {
  positive: number;
  neutral: number;
  negative: number;
  mixed: number;
  evaluable: number;
  reviewCount: number;
}

/** 04 态度分布·按产品×平台拆分的负面计数 */
export interface DashboardAttitudePlatformNegative {
  productId: string;
  platform: string;
  negative: number;
  evaluable: number;
}

/** 04 态度分布·负面集中的问题（窗口内负面计数排序） */
export interface DashboardNegativeQuestion {
  productId: string;
  promptId: string;
  question: string;
  concernName: string;
  negative: number;
  evaluable: number;
}

/** 04 态度分布·负面集中问题下的真实回答片段 */
export interface DashboardNegativeAnswer {
  attemptId: string;
  productId: string;
  promptId: string;
  platform: string;
  question: string;
  answer: string;
  citedAt: string;
}

/** 04 态度分布·负面问题回答引用的来源域名 */
export interface DashboardNegativeSource {
  productId: string;
  domain: string;
  name: string;
  count: number;
}

/** 04 态度分布·负面洞察（前端按选中产品过滤） */
export interface DashboardAttitudeInsights {
  platformNegative: DashboardAttitudePlatformNegative[];
  topNegativeQuestions: DashboardNegativeQuestion[];
  negativeAnswers: DashboardNegativeAnswer[];
  negativeSources: DashboardNegativeSource[];
}

/** 负面回答详情页：原始回答全文与引用来源 */
export interface DashboardAnswerCitation {
  url: string;
  title: string;
  domain: string;
  name: string;
}

export interface DashboardAnswerDetail {
  attemptId: string;
  productId: string;
  productName: string;
  platform: string;
  question: string;
  answer: string;
  citedAt: string;
  citations: DashboardAnswerCitation[];
}

/** 12 主题（旅程）提及率行；prompts 为该主题下去重问题原文（最多 50 条） */
export interface DashboardJourneyRow {
  journey: string;
  productId: string;
  productName: string;
  mentionCount: number;
  validCount: number;
  prompts: string[];
}

/** 08 竞品提及差行（本品聚合值来自 mentionRate；validAnswerCount 为本品监测样本数） */
export interface DashboardGapRow {
  competitorId: string;
  competitorName: string;
  ownMentionCount: number;
  ownValidCount: number;
  competitorMentionCount: number;
  competitorValidCount: number;
}

/** 09 声量份额行 */
export interface DashboardShareItem {
  productId: string;
  productName: string;
  own: boolean;
  mentionCount: number;
}

/** 13 未覆盖机会清单行；pending=true 表示应采集但窗口内无有效回答 */
export interface DashboardOpportunityRow {
  promptId: string;
  promptText: string;
  platforms: string[];
  validAnswerCount: number;
  competitorNames: string[];
  lastDate: string;
  pending: boolean;
}

export interface DashboardProductMetric {
  mentionCount: number;
  validCount: number;
}

export interface DashboardCoverageMetric {
  coveredCount: number;
  totalCount: number;
  items: DashboardCoverageItem[];
}

export interface DashboardRecommendMetric {
  recommendedCount: number;
  validCount: number;
}

export interface DashboardRankMetric {
  rankSum: number;
  rankedCount: number;
}

export interface DashboardRatioMetric {
  numerator: number;
  denominator: number;
}

/** 明确推荐率（窗口汇总）：组内自有产品 + 该组竞品 */
export interface DashboardRecommendProductItem {
  productId: string;
  productName: string;
  /** true=本组自有产品，false=竞品 */
  own: boolean;
  recommendedCount: number;
  validCount: number;
}

export interface DashboardWinMetric {
  winCount: number;
  comparableCount: number;
}

/** GET /api/dashboard/group/summary：窗口汇总类卡（02/03/04/05/06/07/08/09/10/11/12/13） */
export interface DashboardGroupSummaryResponse {
  window: DashboardWindow;
  products: DashboardGroupProduct[];
  /** 全局平台清单（含未采样平台，前端照常展示为未覆盖） */
  allPlatforms: string[];
  /** 01 提及率窗口值，键=productId */
  mention: Record<string, DashboardProductMetric>;
  /** 02 问题覆盖率，键=productId */
  coverage: Record<string, DashboardCoverageMetric>;
  /** 03 跨平台覆盖度，键=productId */
  platforms: Record<string, DashboardPlatformStatus[]>;
  /** 04 明确推荐率，键=productId */
  recommend: Record<string, DashboardRecommendMetric>;
  /** 明确推荐率全产品视图（自有 + 竞品，按推荐率降序；无样本产品不在列表） */
  recommendAll: DashboardRecommendProductItem[];
  /** 05 有条件平均排名，键=productId */
  avgRank: Record<string, DashboardRankMetric>;
  /** 06 Top3 推荐覆盖率，键=productId */
  top3: Record<string, DashboardRatioMetric>;
  /** 07 首位推荐覆盖率，键=productId */
  firstRank: Record<string, DashboardRatioMetric>;
  /** 10 推荐胜率，键=productId（仅本品维度，无竞品拆分） */
  winRate: Record<string, DashboardWinMetric>;
  /** 11 态度分布，键=productId */
  attitude: Record<string, DashboardAttitudeSummary>;
  /** 04 态度分布·负面洞察（平台拆分、负面集中问题、真实回答与引用来源） */
  attitudeInsights: DashboardAttitudeInsights;
  /** 12 主题提及率（journey × 产品行） */
  journey: DashboardJourneyRow[];
  /** 08 竞品提及差表 */
  gap: DashboardGapRow[];
  /** 09 声量份额（本品+竞品） */
  share: DashboardShareItem[];
  /** 13 未覆盖机会清单 */
  opportunity: DashboardOpportunityRow[];
}

/** GET /api/dashboard/group/trends：按日序列类卡（01/03/05/06/07/10） */
export interface DashboardGroupTrendsResponse {
  window: DashboardWindow;
  products: DashboardGroupProduct[];
  mentionTrend: Record<string, DashboardMentionPoint[]>;
  /** 01 单产品视图按平台拆线：productId → platform → 逐日序列（platform 筛选时仅含该平台） */
  mentionTrendByPlatform: Record<string, Record<string, DashboardMentionPoint[]>>;
  /** 01 自有 vs 竞品对比：竞品 productId → 逐日提及序列（已排除组内自有产品） */
  competitorTrend: Record<string, DashboardMentionPoint[]>;
  /** 明确推荐率逐日序列：自有 + 竞品 productId → 逐日推荐分子/分母（用于明确推荐率对比趋势） */
  recommendTrend: Record<string, DashboardRatioPoint[]>;
  /** 竞品 productId → 展示名（取自差距表 product_name） */
  competitorNames: Record<string, string>;
  platformTrend: Record<string, DashboardPlatformPoint[]>;
  rankTrend: Record<string, DashboardRankPoint[]>;
  top3Trend: Record<string, DashboardRatioPoint[]>;
  firstRankTrend: Record<string, DashboardRatioPoint[]>;
  winTrend: Record<string, DashboardRatioPoint[]>;
}

/** 14 采集明细行（应采集数=plannedCount，有效回答数=validCount） */
export interface DashboardCollectionRow {
  date: string;
  platform: string;
  plannedCount: number;
  validCount: number;
}

/** GET /api/dashboard/group/collection：14 采集成功率明细（按日期×平台） */
export interface DashboardCollectionResponse {
  window: DashboardWindow;
  platforms: string[];
  rows: DashboardCollectionRow[];
}

/** POST /api/app-analytics/track：页面访问埋点请求 */
export interface AppAnalyticsTrackRequest {
  /** 前端路由路径（动态段由服务端归一，如 /dashboard/answer/:attemptId） */
  page: string;
}

export interface AppAnalyticsTrackResponse {
  ok: boolean;
}

/** 报表概览：用户数趋势点（按日，Asia/Shanghai，来自应用内页面访问埋点） */
export interface DevAnalyticsUserPoint {
  date: string;
  activeUsers: number;
  newUsers: number;
  totalUsers: number;
}

/** 报表概览：页面访问趋势点（按日） */
export interface DevAnalyticsPageViewPoint {
  date: string;
  all: number;
  desktop: number;
  mobile: number;
}

/** 报表概览：接口请求趋势点（按日） */
export interface DevAnalyticsRequestPoint {
  date: string;
  total: number;
  error: number;
}

/** 报表概览：接口延迟趋势点（按日，毫秒，按延迟分桶估算，仅含有数据的日期） */
export interface DevAnalyticsLatencyPoint {
  date: string;
  p50: number;
  p99: number;
}

/** 报表概览：区间汇总 */
export interface DevAnalyticsSummary {
  pageViews: number;
  desktopViews: number;
  mobileViews: number;
  /** 最新一天的活跃用户数 */
  activeUsers: number;
  /** 区间内新增用户合计 */
  newUsers: number;
  /** 最新累计用户数 */
  totalUsers: number;
  requests: number;
  errors: number;
  /** 错误率（0-100） */
  errorRate: number;
  /** 区间 P50（毫秒，按延迟分桶估算） */
  p50LatencyMs: number;
  /** 区间 P99（毫秒，按延迟分桶估算） */
  p99LatencyMs: number;
}

/** 报表概览：页面访问分布（按页面路径） */
export interface DevAnalyticsPageStat {
  page: string;
  /** 页面访问次数 */
  pv: number;
  /** 访问过该页面的去重用户数 */
  users: number;
}

export interface DevAnalyticsOperationStat {
  action: GeoOperationLogAction;
  label: string;
  count: number;
}

export interface DevAnalyticsTopUser {
  userId: string;
  userName: string;
  count: number;
}

export interface DevAnalyticsMigration {
  createdAt: string;
  totalRows: number;
  ok: boolean;
  message: string;
}

/** 报表概览：访问成员（按应用内页面访问埋点里的登录用户聚合） */
export interface DevAnalyticsVisitor {
  userId: string;
  /** 服务端按用户 ID 补全的姓名；查不到时为空串 */
  userName: string;
  /** 头像 URL；查不到时为 null */
  avatar: string | null;
  /** 区间内首次访问日期 YYYY-MM-DD */
  firstSeen: string;
  /** 区间内最近访问日期 YYYY-MM-DD */
  lastSeen: string;
  /** 区间内访问天数 */
  activeDays: number;
  /** 区间内页面访问次数 */
  pv: number;
  /** 访问设备：desktop / mobile */
  devices: string[];
  /** 访问过的前端页面 */
  pages: string[];
}

/** GET /api/developer/analytics/overview：开发者控制台报表概览（应用内埋点统计 + 应用内运营） */
export interface DevAnalyticsOverview {
  days: number;
  /** 埋点数据最近一次写入时间 */
  updatedAt: string | null;
  /** 埋点数据覆盖的起止日期 */
  dataStart: string | null;
  dataEnd: string | null;
  summary: DevAnalyticsSummary;
  userTrend: DevAnalyticsUserPoint[];
  pageViewTrend: DevAnalyticsPageViewPoint[];
  requestTrend: DevAnalyticsRequestPoint[];
  latencyTrend: DevAnalyticsLatencyPoint[];
  operations: {
    total: number;
    byAction: DevAnalyticsOperationStat[];
    topUsers: DevAnalyticsTopUser[];
  };
  migrations: DevAnalyticsMigration[];
  /** 区间内页面访问分布，按访问次数降序 */
  pageDistribution: DevAnalyticsPageStat[];
  /** 区间内访问过应用的成员，按最近访问降序 */
  visitors: DevAnalyticsVisitor[];
}

// ===== 对外开放接口（/openapi，供其他系统只读访问） =====

/** 品牌产品资料（geo_product_profiles，按业务组一条） */
export interface OpenApiProductProfile {
  brandName: string;
  commonName: string | null;
  productCategory: string | null;
  indication: string | null;
  dosage: string | null;
  manufacturer: string | null;
  features: string | null;
  sources: string | null;
}

export interface OpenApiCatalogProduct {
  productId: string;
  productName: string;
  activeName: string | null;
  description: string | null;
  /** 该产品监测数据最早日期 YYYY-MM-DD */
  dataStart: string | null;
  /** 该产品监测数据最晚日期 YYYY-MM-DD */
  dataEnd: string | null;
}

export interface OpenApiCatalogGroup {
  category: string;
  products: OpenApiCatalogProduct[];
  profile: OpenApiProductProfile | null;
}

/** GET /openapi/products：产品与品牌资料清单 */
export interface OpenApiProductsResponse {
  window: DashboardWindow;
  platforms: string[];
  groups: OpenApiCatalogGroup[];
}

/** 单个问题（prompt）的覆盖情况 */
export interface OpenApiQuestionItem {
  promptId: string;
  promptText: string;
  covered: boolean;
  mentionCount: number;
  validCount: number;
}

export interface OpenApiProductQuestions {
  productId: string;
  productName: string;
  coveredCount: number;
  totalCount: number;
  /** 问题覆盖率（0-1 比例；totalCount=0 时为 null） */
  coverageRate: number | null;
  items: OpenApiQuestionItem[];
}

/** GET /openapi/questions：按业务组返回各产品的问题清单与覆盖情况 */
export interface OpenApiQuestionsResponse {
  category: string;
  window: DashboardWindow;
  products: OpenApiProductQuestions[];
}
