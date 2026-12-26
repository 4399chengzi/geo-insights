/* eslint-disable */
/** auto generated, do not edit */
import { sql } from 'drizzle-orm';
import { bigint, boolean, date, doublePrecision, index, integer, jsonb, pgTable, text, time, uniqueIndex, uuid, varchar, customType } from "drizzle-orm/pg-core"

export const customTimestamptz = customType<{
  data: Date;
  driverData: string;
  config: { precision?: number };
}>({
  dataType(config) {
    const precision = typeof config?.precision !== 'undefined'
      ? ` (${config.precision})`
      : '';
    return `timestamptz${precision}`;
  },
  toDriver(value: Date | string | number) {
    if (value == null) return value as any;
    if (typeof value === 'number') return new Date(value).toISOString();
    if (typeof value === 'string') return value;
    if (value instanceof Date) return value.toISOString();
    throw new Error('Invalid timestamp value');
  },
  fromDriver(value: string | Date): Date {
    if (value instanceof Date) return value;
    return new Date(value);
  },
});

export const userProfile = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return 'user_profile';
  },
  toDriver(value: string) {
    return sql`ROW(${value})::user_profile`;
  },
  fromDriver(value: string) {
    const [userId] = value.slice(1, -1).split(',');
    return userId.trim();
  },
});

export type FileAttachment = {
  bucket_id: string;
  file_path: string;
};

export const fileAttachment = customType<{
  data: FileAttachment;
  driverData: string;
}>({
  dataType() {
    return 'file_attachment';
  },
  toDriver(value: FileAttachment) {
    return sql`ROW(${value.bucket_id},${value.file_path})::file_attachment`;
  },
  fromDriver(value: string): FileAttachment {
    const [bucketId, filePath] = value.slice(1, -1).split(',');
    return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
  },
});

export function escapeLiteral(str: string): string {
  return "'" + str.replace(/'/g, "''") + "'";
}

export const userProfileArray = customType<{
  data: string[];
  driverData: string;
}>({
  dataType() {
    return 'user_profile[]';
  },
  toDriver(value: string[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::user_profile[]`;
    }
    const elements = value.map(id => `ROW(${escapeLiteral(id)})::user_profile`).join(',');
    return sql.raw(`ARRAY[${elements}]::user_profile[]`);
  },
  fromDriver(value: string): string[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => m.slice(1, -1).split(',')[0].trim());
  },
});

export const fileAttachmentArray = customType<{
  data: FileAttachment[];
  driverData: string;
}>({
  dataType() {
    return 'file_attachment[]';
  },
  toDriver(value: FileAttachment[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::file_attachment[]`;
    }
    const elements = value.map(f =>
      `ROW(${escapeLiteral(f.bucket_id)},${escapeLiteral(f.file_path)})::file_attachment`
    ).join(',');
    return sql.raw(`ARRAY[${elements}]::file_attachment[]`);
  },
  fromDriver(value: string): FileAttachment[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => {
      const [bucketId, filePath] = m.slice(1, -1).split(',');
      return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
    });
  },
});

export const geoAppApiMetrics = pgTable("geo_app_api_metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date").notNull(),
  metricKey: varchar("metric_key", { length: 32 }).notNull(),
  count: integer("count").notNull().default(0),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_geo_app_api_metrics_key").on(table.statDate, table.metricKey),
]);

export const geoAppVisits = pgTable("geo_app_visits", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date").notNull(),
  userId: varchar("user_id", { length: 64 }).notNull(),
  pagePath: varchar("page_path", { length: 255 }).notNull(),
  deviceType: varchar("device_type", { length: 16 }).notNull(),
  env: varchar("env", { length: 16 }).notNull().default('runtime'),
  pv: integer("pv").notNull().default(1),
  firstSeenAt: customTimestamptz("first_seen_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  lastSeenAt: customTimestamptz("last_seen_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_geo_app_visits_key").on(table.statDate, table.userId, table.pagePath, table.deviceType),
  index("idx_geo_app_visits_date").on(table.statDate),
]);

export const geoPlatformVisitors = pgTable("geo_platform_visitors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: varchar("user_id", { length: 64 }).notNull(),
  statDate: date("stat_date").notNull(),
  requestCount: integer("request_count").notNull().default(0),
  devices: varchar("devices", { length: 64 }).notNull(),
  pages: text("pages").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("geo_platform_visitors_key_idx").on(table.userId, table.statDate),
]);

export const geoPlatformAnalytics = pgTable("geo_platform_analytics", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date").notNull(),
  family: varchar("family", { length: 32 }).notNull(),
  series: varchar("series", { length: 32 }).notNull(),
  value: doublePrecision("value").notNull().default(0),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("geo_platform_analytics_key_idx").on(table.statDate, table.family, table.series),
]);

export const geoNextPlans = pgTable("geo_next_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: varchar("category", { length: 64 }).notNull(),
  planMonth: varchar("plan_month", { length: 7 }).notNull(),
  content: text("content").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_geo_next_plans_key").on(table.category, table.planMonth),
]);

export const geoPermissionChanges = pgTable("geo_permission_changes", {
  id: uuid("id").primaryKey().defaultRandom(),
  operatorUserId: varchar("operator_user_id", { length: 64 }).notNull(),
  targetUserId: varchar("target_user_id", { length: 64 }).notNull(),
  scope: varchar("scope", { length: 32 }).notNull(),
  productId: varchar("product_id", { length: 64 }),
  oldLevel: varchar("old_level", { length: 32 }),
  newLevel: varchar("new_level", { length: 32 }),
  action: varchar("action", { length: 32 }).notNull(),
  createdAt: customTimestamptz("created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_geo_perm_changes_created").on(table.createdAt),
]);

export const geoPermissionGrants = pgTable("geo_permission_grants", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: varchar("user_id", { length: 64 }).notNull(),
  scope: varchar("scope", { length: 32 }).notNull(),
  productId: varchar("product_id", { length: 64 }),
  accessLevel: varchar("access_level", { length: 32 }).notNull(),
  grantedBy: varchar("granted_by", { length: 64 }),
  grantedAt: customTimestamptz("granted_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  // Complex index: CREATE UNIQUE INDEX idx_geo_perm_grants_unique ON geo_permission_grants USING btree (user_id, scope, COALESCE(product_id, '~'::character varying)),
  index("idx_geo_perm_grants_product").on(table.productId),
]);

export const geoOperationLogs = pgTable("geo_operation_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: varchar("user_id", { length: 64 }).notNull(),
  userName: varchar("user_name", { length: 255 }).notNull(),
  action: varchar("action", { length: 64 }).notNull(),
  category: varchar("category", { length: 64 }),
  detail: varchar("detail", { length: 1024 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_geo_operation_logs_created").on(table.createdAt),
]);

export const geoAnswerTexts = pgTable("geo_answer_texts", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  unitId: uuid("unit_id"),
  attemptId: uuid("attempt_id"),
  platform: varchar("platform", { length: 32 }),
  promptId: uuid("prompt_id"),
  question: text("question"),
  answer: text("answer"),
  citedAt: customTimestamptz("cited_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_geo_answer_texts_run_id").on(table.runId),
  index("idx_geo_answer_texts_attempt_id").on(table.attemptId),
]);

export const geoAnswerCitations = pgTable("geo_answer_citations", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  attemptId: uuid("attempt_id"),
  unitId: uuid("unit_id"),
  platform: varchar("platform", { length: 32 }),
  url: text("url").notNull(),
  title: text("title"),
  citedAt: customTimestamptz("cited_at", { precision: 6 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_geo_answer_citations_run_id").on(table.runId),
  index("idx_geo_answer_citations_attempt_id").on(table.attemptId),
]);

export const metricDictionary = pgTable("metric_dictionary", {
  id: uuid("id").primaryKey().defaultRandom(),
  metricCode: varchar("metric_code", { length: 64 }).notNull().unique(),
  metricName: varchar("metric_name", { length: 100 }).notNull(),
  /**
   * @type string[]
   */
  aliasesJson: jsonb("aliases_json").notNull().default('[]'),
  groupNo: integer("group_no").notNull(),
  groupName: varchar("group_name", { length: 50 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  priority: varchar("priority", { length: 8 }).notNull(),
  plainDefinition: text("plain_definition").notNull(),
  definition: text("definition").notNull(),
  businessValue: text("business_value").notNull(),
  formula: text("formula").notNull(),
  calculationNotes: text("calculation_notes").notNull(),
  exampleTemplate: text("example_template").notNull(),
  dataSource: varchar("data_source", { length: 255 }).notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: customTimestamptz("created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_metric_dictionary_code").on(table.metricCode),
]);

export const geoProductProfiles = pgTable("geo_product_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: varchar("category", { length: 64 }).notNull().unique(),
  brandName: varchar("brand_name", { length: 128 }).notNull(),
  commonName: varchar("common_name", { length: 128 }),
  productCategory: varchar("product_category", { length: 128 }),
  indication: text("indication"),
  dosage: text("dosage"),
  manufacturer: varchar("manufacturer", { length: 255 }),
  features: text("features"),
  sources: text("sources"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_geo_product_profiles_category").on(table.category),
]);

export const geoReportHistory = pgTable("geo_report_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: varchar("category", { length: 64 }).notNull(),
  month: varchar("month", { length: 7 }).notNull(),
  reason: varchar("reason", { length: 16 }).notNull().default('auto'),
  html: text("html"),
  facts: text("facts"),
  analysis: text("analysis"),
  model: varchar("model", { length: 64 }),
  reportVersion: integer("report_version").notNull().default(0),
  generatedAt: customTimestamptz("generated_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_geo_report_history_key").on(table.category, table.month, table.createdAt),
]);

export const geoAnalysisReports = pgTable("geo_analysis_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: varchar("category", { length: 64 }).notNull(),
  month: varchar("month", { length: 7 }).notNull(),
  windowStart: date("window_start"),
  windowEnd: date("window_end"),
  facts: text("facts").notNull().default('{}'),
  analysis: text("analysis").notNull().default('{}'),
  model: varchar("model", { length: 64 }),
  reportVersion: integer("report_version").notNull().default(0),
  cacheVersion: varchar("cache_version", { length: 40 }),
  generatedAt: customTimestamptz("generated_at", { precision: 3 }),
  taskStatus: varchar("task_status", { length: 16 }).notNull().default('idle'),
  taskError: text("task_error"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("idx_geo_analysis_reports_key").on(table.category, table.windowStart, table.windowEnd),
]);

export const geoMigrationLogs = pgTable("geo_migration_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceLabel: varchar("source_label", { length: 255 }).notNull(),
  /**
   * @type string[]
   */
  tables: jsonb("tables").notNull().default('[]'),
  totalRows: integer("total_rows").notNull().default(0),
  ok: boolean("ok").notNull().default(true),
  message: text("message").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_migration_logs_created_idx").on(table.createdAt),
]);

export const geoDevSettings = pgTable("geo_dev_settings", {
  key: varchar("key", { length: 128 }).primaryKey(),
  value: text("value").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

export const geoGeneratedReports = pgTable("geo_generated_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  productName: varchar("product_name", { length: 128 }).notNull(),
  windowStart: date("window_start").notNull(),
  windowEnd: date("window_end").notNull(),
  html: text("html").notNull(),
  model: varchar("model", { length: 64 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_generated_reports_product_idx").on(table.productName, table.createdAt),
]);

export const geoCollectionValidityDaily = pgTable("geo_collection_validity_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  statDate: date("stat_date"),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  completeCount: bigint("complete_count", { mode: 'number' }),
  opportunityCount: bigint("opportunity_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_collection_validity_daily_stat_date_idx").on(table.statDate),
  index("geo_collection_validity_daily_concern_id_idx").on(table.concernId),
]);

export const geoPlatformCoverageDaily = pgTable("geo_platform_coverage_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  productId: uuid("product_id"),
  platform: varchar("platform", { length: 16 }),
  validRunCount: bigint("valid_run_count", { mode: 'number' }),
  mentionedRunCount: bigint("mentioned_run_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_platform_coverage_daily_stat_date_idx").on(table.statDate),
  index("geo_platform_coverage_daily_product_id_idx").on(table.productId),
]);

export const geoOpportunityDaily = pgTable("geo_opportunity_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  opportunityCount: bigint("opportunity_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_opportunity_daily_stat_date_idx").on(table.statDate),
  index("geo_opportunity_daily_product_id_idx").on(table.productId),
  index("geo_opportunity_daily_concern_id_idx").on(table.concernId),
]);

export const geoCompetitorMentionGapDaily = pgTable("geo_competitor_mention_gap_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  primaryProductId: uuid("primary_product_id"),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_competitor_mention_gap_daily_stat_date_idx").on(table.statDate),
  index("geo_competitor_mention_gap_daily_product_id_idx").on(table.productId),
  index("geo_competitor_mention_gap_daily_concern_id_idx").on(table.concernId),
]);

export const geoConditionalRankDaily = pgTable("geo_conditional_rank_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  rankSum: bigint("rank_sum", { mode: 'number' }),
  rankedAnswerCount: bigint("ranked_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_conditional_rank_daily_stat_date_idx").on(table.statDate),
  index("geo_conditional_rank_daily_product_id_idx").on(table.productId),
  index("geo_conditional_rank_daily_concern_id_idx").on(table.concernId),
]);

export const geoJourneyMentionRateDaily = pgTable("geo_journey_mention_rate_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  journey: varchar("journey", { length: 20 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_journey_mention_rate_daily_stat_date_idx").on(table.statDate),
  index("geo_journey_mention_rate_daily_product_id_idx").on(table.productId),
  index("geo_journey_mention_rate_daily_concern_id_idx").on(table.concernId),
]);

export const geoProductAttitudeDaily = pgTable("geo_product_attitude_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  positiveCount: bigint("positive_count", { mode: 'number' }),
  neutralCount: bigint("neutral_count", { mode: 'number' }),
  negativeCount: bigint("negative_count", { mode: 'number' }),
  mixedCount: bigint("mixed_count", { mode: 'number' }),
  evaluableCount: bigint("evaluable_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_product_attitude_daily_stat_date_idx").on(table.statDate),
  index("geo_product_attitude_daily_product_id_idx").on(table.productId),
  index("geo_product_attitude_daily_concern_id_idx").on(table.concernId),
]);

export const geoRecommendationWinRateDaily = pgTable("geo_recommendation_win_rate_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  winCount: bigint("win_count", { mode: 'number' }),
  comparableCount: bigint("comparable_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_recommendation_win_rate_daily_stat_date_idx").on(table.statDate),
  index("geo_recommendation_win_rate_daily_product_id_idx").on(table.productId),
  index("geo_recommendation_win_rate_daily_concern_id_idx").on(table.concernId),
]);

export const geoRecommendationRateDaily = pgTable("geo_recommendation_rate_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  recommendedCount: bigint("recommended_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_recommendation_rate_daily_stat_date_idx").on(table.statDate),
  index("geo_recommendation_rate_daily_product_id_idx").on(table.productId),
  index("geo_recommendation_rate_daily_concern_id_idx").on(table.concernId),
]);

export const geoTop3CoverageDaily = pgTable("geo_top3_coverage_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  top3Count: bigint("top3_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_top3_coverage_daily_stat_date_idx").on(table.statDate),
  index("geo_top3_coverage_daily_product_id_idx").on(table.productId),
  index("geo_top3_coverage_daily_concern_id_idx").on(table.concernId),
]);

export const geoFirstRankCoverageDaily = pgTable("geo_first_rank_coverage_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  firstCount: bigint("first_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_first_rank_coverage_daily_stat_date_idx").on(table.statDate),
  index("geo_first_rank_coverage_daily_product_id_idx").on(table.productId),
  index("geo_first_rank_coverage_daily_concern_id_idx").on(table.concernId),
]);

export const geoVoiceShareDaily = pgTable("geo_voice_share_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_voice_share_daily_stat_date_idx").on(table.statDate),
  index("geo_voice_share_daily_product_id_idx").on(table.productId),
  index("geo_voice_share_daily_concern_id_idx").on(table.concernId),
]);

export const geoMentionProductTotalSummary = pgTable("geo_mention_product_total_summary", {
  id: uuid("id").primaryKey().defaultRandom(),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_product_total_summary_product_id_idx").on(table.productId),
]);

export const geoMentionProductDaySummary = pgTable("geo_mention_product_day_summary", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  sourceCreatedAt: customTimestamptz("source_created_at", { precision: 3 }),
  sourceRunId: uuid("source_run_id"),
  sourceConcernId: uuid("source_concern_id"),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_product_day_summary_stat_date_idx").on(table.statDate),
  index("geo_mention_product_day_summary_product_id_idx").on(table.productId),
]);

export const geoMentionProductDaily = pgTable("geo_mention_product_daily", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  promptId: uuid("prompt_id"),
  promptText: text("prompt_text"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_product_daily_stat_date_idx").on(table.statDate),
  index("geo_mention_product_daily_product_id_idx").on(table.productId),
]);

export const geoMentionRate = pgTable("geo_mention_rate", {
  id: uuid("id").primaryKey().defaultRandom(),
  statDate: date("stat_date"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  promptId: uuid("prompt_id"),
  promptText: text("prompt_text"),
  concernType: integer("concern_type"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_rate_stat_date_idx").on(table.statDate),
  index("geo_mention_rate_product_id_idx").on(table.productId),
  index("geo_mention_rate_concern_id_idx").on(table.concernId),
]);

export const geoOpportunityAnswers = pgTable("geo_opportunity_answers", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  attemptId: uuid("attempt_id"),
  productId: uuid("product_id"),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  /**
   * @type { string[] }
   */
  peerIds: jsonb("peer_ids"),
  resultId: uuid("result_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_opportunity_answers_run_id_idx").on(table.runId),
  index("geo_opportunity_answers_product_id_idx").on(table.productId),
  index("geo_opportunity_answers_concern_id_idx").on(table.concernId),
]);

export const geoOpportunityRun = pgTable("geo_opportunity_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  opportunityCount: bigint("opportunity_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_opportunity_run_run_id_idx").on(table.runId),
  index("geo_opportunity_run_product_id_idx").on(table.productId),
  index("geo_opportunity_run_concern_id_idx").on(table.concernId),
]);

export const geoCompetitorMentionGapRun = pgTable("geo_competitor_mention_gap_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  primaryProductId: uuid("primary_product_id"),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_competitor_mention_gap_run_run_id_idx").on(table.runId),
  index("geo_competitor_mention_gap_run_product_id_idx").on(table.productId),
  index("geo_competitor_mention_gap_run_concern_id_idx").on(table.concernId),
]);

export const geoConditionalRankRun = pgTable("geo_conditional_rank_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  rankSum: bigint("rank_sum", { mode: 'number' }),
  rankedAnswerCount: bigint("ranked_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_conditional_rank_run_run_id_idx").on(table.runId),
  index("geo_conditional_rank_run_product_id_idx").on(table.productId),
  index("geo_conditional_rank_run_concern_id_idx").on(table.concernId),
]);

export const geoJourneyMentionRateRun = pgTable("geo_journey_mention_rate_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  journey: varchar("journey", { length: 20 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_journey_mention_rate_run_run_id_idx").on(table.runId),
  index("geo_journey_mention_rate_run_product_id_idx").on(table.productId),
  index("geo_journey_mention_rate_run_concern_id_idx").on(table.concernId),
]);

export const geoProductAttitudeRun = pgTable("geo_product_attitude_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  positiveCount: bigint("positive_count", { mode: 'number' }),
  neutralCount: bigint("neutral_count", { mode: 'number' }),
  negativeCount: bigint("negative_count", { mode: 'number' }),
  mixedCount: bigint("mixed_count", { mode: 'number' }),
  evaluableCount: bigint("evaluable_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_product_attitude_run_run_id_idx").on(table.runId),
  index("geo_product_attitude_run_product_id_idx").on(table.productId),
  index("geo_product_attitude_run_concern_id_idx").on(table.concernId),
]);

export const geoRecommendationWinRateRun = pgTable("geo_recommendation_win_rate_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  winCount: bigint("win_count", { mode: 'number' }),
  comparableCount: bigint("comparable_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_recommendation_win_rate_run_run_id_idx").on(table.runId),
  index("geo_recommendation_win_rate_run_product_id_idx").on(table.productId),
  index("geo_recommendation_win_rate_run_concern_id_idx").on(table.concernId),
]);

export const geoRecommendationRateRun = pgTable("geo_recommendation_rate_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  recommendedCount: bigint("recommended_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_recommendation_rate_run_run_id_idx").on(table.runId),
  index("geo_recommendation_rate_run_product_id_idx").on(table.productId),
  index("geo_recommendation_rate_run_concern_id_idx").on(table.concernId),
]);

export const geoTop3CoverageRun = pgTable("geo_top3_coverage_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  top3Count: bigint("top3_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_top3_coverage_run_run_id_idx").on(table.runId),
  index("geo_top3_coverage_run_product_id_idx").on(table.productId),
  index("geo_top3_coverage_run_concern_id_idx").on(table.concernId),
]);

export const geoFirstRankCoverageRun = pgTable("geo_first_rank_coverage_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  firstCount: bigint("first_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  reviewCount: bigint("review_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_first_rank_coverage_run_run_id_idx").on(table.runId),
  index("geo_first_rank_coverage_run_product_id_idx").on(table.productId),
  index("geo_first_rank_coverage_run_concern_id_idx").on(table.concernId),
]);

export const geoMentionRunPlatforms = pgTable("geo_mention_run_platforms", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  platform: varchar("platform", { length: 16 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_run_platforms_run_id_idx").on(table.runId),
]);

export const geoMentionRunProduct = pgTable("geo_mention_run_product", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  promptId: uuid("prompt_id"),
  promptText: text("prompt_text"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_run_product_run_id_idx").on(table.runId),
  index("geo_mention_run_product_product_id_idx").on(table.productId),
]);

export const geoMentionRunConcern = pgTable("geo_mention_run_concern", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  platform: varchar("platform", { length: 16 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  promptId: uuid("prompt_id"),
  promptText: text("prompt_text"),
  concernType: integer("concern_type"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_run_concern_run_id_idx").on(table.runId),
  index("geo_mention_run_concern_product_id_idx").on(table.productId),
  index("geo_mention_run_concern_concern_id_idx").on(table.concernId),
]);

export const geoVoiceShareRun = pgTable("geo_voice_share_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  concernId: uuid("concern_id"),
  concernVersion: integer("concern_version"),
  concernName: varchar("concern_name", { length: 100 }),
  productId: uuid("product_id"),
  productName: varchar("product_name", { length: 80 }),
  promptId: uuid("prompt_id"),
  platform: varchar("platform", { length: 16 }),
  mentionCount: bigint("mention_count", { mode: 'number' }),
  validAnswerCount: bigint("valid_answer_count", { mode: 'number' }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_voice_share_run_run_id_idx").on(table.runId),
  index("geo_voice_share_run_product_id_idx").on(table.productId),
  index("geo_voice_share_run_concern_id_idx").on(table.concernId),
]);

export const geoMentionRuns = pgTable("geo_mention_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id"),
  taskId: uuid("task_id"),
  runCreatedAt: customTimestamptz("run_created_at", { precision: 3 }),
  requestedRevision: bigint("requested_revision", { mode: 'number' }),
  appliedRevision: bigint("applied_revision", { mode: 'number' }),
  dirtyAt: customTimestamptz("dirty_at", { precision: 3 }),
  availableAt: customTimestamptz("available_at", { precision: 3 }),
  publishedAt: customTimestamptz("published_at", { precision: 3 }),
  batchId: uuid("batch_id"),
  status: varchar("status", { length: 24 }),
  failureCount: integer("failure_count"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_mention_runs_run_id_idx").on(table.runId),
  index("geo_mention_runs_task_id_idx").on(table.taskId),
  index("geo_mention_runs_published_at_idx").on(table.publishedAt),
]);

export const geoTasks = pgTable("geo_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id"),
  name: varchar("name", { length: 80 }),
  /**
   * @type { string[] }
   */
  platforms: jsonb("platforms"),
  status: integer("status"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  sourcePlanId: uuid("source_plan_id"),
  sourcePlanName: varchar("source_plan_name", { length: 80 }),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

export const geoPlans = pgTable("geo_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id"),
  name: varchar("name", { length: 80 }),
  time: time("time"),
  /**
   * @type { string[] }
   */
  platforms: jsonb("platforms"),
  status: integer("status"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  nextRunAt: customTimestamptz("next_run_at", { precision: 3 }),
  /**
   * @type { [key: string]: unknown }
   */
  schedule: jsonb("schedule"),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

export const geoConcerns = pgTable("geo_concerns", {
  id: uuid("id").primaryKey().defaultRandom(),
  concernId: uuid("concern_id"),
  name: varchar("name", { length: 100 }),
  journey: varchar("journey", { length: 20 }),
  /**
   * @type { string[] }
   */
  tags: jsonb("tags"),
  brandLed: integer("brand_led"),
  standardText: text("standard_text"),
  sourceUrl: varchar("source_url", { length: 2000 }),
  effectiveDate: date("effective_date"),
  status: integer("status"),
  version: integer("version"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  type: integer("type"),
  productId: uuid("product_id"),
  /**
   * @type { [key: string]: unknown }
   */
  metricConfig: jsonb("metric_config"),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_concerns_product_id_idx").on(table.productId),
  index("geo_concerns_concern_id_idx").on(table.concernId),
]);

export const geoCompanies = pgTable("geo_companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id"),
  name: varchar("name", { length: 80 }),
  type: integer("type"),
  industry: varchar("industry", { length: 80 }),
  description: varchar("description", { length: 1000 }),
  status: integer("status"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  activeName: varchar("active_name", { length: 80 }),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

export const geoBrands = pgTable("geo_brands", {
  id: uuid("id").primaryKey().defaultRandom(),
  brandId: uuid("brand_id"),
  companyId: uuid("company_id"),
  name: varchar("name", { length: 80 }),
  /**
   * @type { string[] }
   */
  aliases: jsonb("aliases"),
  domain: varchar("domain", { length: 250 }),
  description: varchar("description", { length: 1000 }),
  status: integer("status"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  activeName: varchar("active_name", { length: 80 }),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

export const geoProducts = pgTable("geo_products", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id"),
  brandId: uuid("brand_id"),
  name: varchar("name", { length: 80 }),
  description: varchar("description", { length: 1000 }),
  status: integer("status"),
  createdAt: customTimestamptz("created_at", { precision: 3 }),
  updatedAt: customTimestamptz("updated_at", { precision: 3 }),
  delFlg: customTimestamptz("del_flg", { precision: 3 }),
  /**
   * @type { string[] }
   */
  aliases: jsonb("aliases"),
  activeName: varchar("active_name", { length: 80 }),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("geo_products_product_id_idx").on(table.productId),
]);

// table aliases
export const geoAnalysisReportsTable = geoAnalysisReports;
export const geoAnswerCitationsTable = geoAnswerCitations;
export const geoAnswerTextsTable = geoAnswerTexts;
export const geoAppApiMetricsTable = geoAppApiMetrics;
export const geoAppVisitsTable = geoAppVisits;
export const geoBrandsTable = geoBrands;
export const geoCollectionValidityDailyTable = geoCollectionValidityDaily;
export const geoCompaniesTable = geoCompanies;
export const geoCompetitorMentionGapDailyTable = geoCompetitorMentionGapDaily;
export const geoCompetitorMentionGapRunTable = geoCompetitorMentionGapRun;
export const geoConcernsTable = geoConcerns;
export const geoConditionalRankDailyTable = geoConditionalRankDaily;
export const geoConditionalRankRunTable = geoConditionalRankRun;
export const geoDevSettingsTable = geoDevSettings;
export const geoFirstRankCoverageDailyTable = geoFirstRankCoverageDaily;
export const geoFirstRankCoverageRunTable = geoFirstRankCoverageRun;
export const geoGeneratedReportsTable = geoGeneratedReports;
export const geoJourneyMentionRateDailyTable = geoJourneyMentionRateDaily;
export const geoJourneyMentionRateRunTable = geoJourneyMentionRateRun;
export const geoMentionProductDailyTable = geoMentionProductDaily;
export const geoMentionProductDaySummaryTable = geoMentionProductDaySummary;
export const geoMentionProductTotalSummaryTable = geoMentionProductTotalSummary;
export const geoMentionRateTable = geoMentionRate;
export const geoMentionRunConcernTable = geoMentionRunConcern;
export const geoMentionRunPlatformsTable = geoMentionRunPlatforms;
export const geoMentionRunProductTable = geoMentionRunProduct;
export const geoMentionRunsTable = geoMentionRuns;
export const geoMigrationLogsTable = geoMigrationLogs;
export const geoNextPlansTable = geoNextPlans;
export const geoOperationLogsTable = geoOperationLogs;
export const geoOpportunityAnswersTable = geoOpportunityAnswers;
export const geoOpportunityDailyTable = geoOpportunityDaily;
export const geoOpportunityRunTable = geoOpportunityRun;
export const geoPermissionChangesTable = geoPermissionChanges;
export const geoPermissionGrantsTable = geoPermissionGrants;
export const geoPlansTable = geoPlans;
export const geoPlatformAnalyticsTable = geoPlatformAnalytics;
export const geoPlatformCoverageDailyTable = geoPlatformCoverageDaily;
export const geoPlatformVisitorsTable = geoPlatformVisitors;
export const geoProductAttitudeDailyTable = geoProductAttitudeDaily;
export const geoProductAttitudeRunTable = geoProductAttitudeRun;
export const geoProductProfilesTable = geoProductProfiles;
export const geoProductsTable = geoProducts;
export const geoRecommendationRateDailyTable = geoRecommendationRateDaily;
export const geoRecommendationRateRunTable = geoRecommendationRateRun;
export const geoRecommendationWinRateDailyTable = geoRecommendationWinRateDaily;
export const geoRecommendationWinRateRunTable = geoRecommendationWinRateRun;
export const geoReportHistoryTable = geoReportHistory;
export const geoTasksTable = geoTasks;
export const geoTop3CoverageDailyTable = geoTop3CoverageDaily;
export const geoTop3CoverageRunTable = geoTop3CoverageRun;
export const geoVoiceShareDailyTable = geoVoiceShareDaily;
export const geoVoiceShareRunTable = geoVoiceShareRun;
export const metricDictionaryTable = metricDictionary;
