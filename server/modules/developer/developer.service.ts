import { Inject, Injectable, Logger, BadRequestException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql, desc } from 'drizzle-orm';
import mysql from 'mysql2/promise';
import { geoAnswerCitations, geoAnswerTexts, geoDevSettings, geoMigrationLogs } from '@server/database/schema';
import type {
  GeoDevAdvancedConfig,
  GeoDevDbConfig,
  GeoDevSettings,
  GeoDbTestResult,
  GeoIncrementalMigrationResult,
  GeoMigrationLog,
  GeoMigrationTableResult,
  GeoSourceTableInfo,
} from '@shared/api.interface';
import type { SaveGeoDevDbConfigDto } from './developer.dto';

const SETTING_KEYS = {
  dbHost: 'db_host',
  dbPort: 'db_port',
  dbUser: 'db_user',
  dbName: 'db_name',
  advAutoRun: 'adv_auto_run',
  advUseCache: 'adv_use_cache',
  promptTemplate: 'prompt_template',
  developerIds: 'developer_user_ids',
  nightlyReanalyzeDate: 'nightly_reanalyze_date',
} as const;

const DEFAULT_SOURCE: GeoDevDbConfig = {
  host: '',
  port: 3306,
  user: '',
  database: '',
  passwordSet: false,
};

const RETENTION_START = '1970-01-01';
/** 单段预算：一段内做完当前能做的批次就停下保存断点，不整批失败 */
const MIGRATION_SOFT_TIMEOUT_MS = 90000;
/** 单次调用内最多续跑段数（段间共享同一会话断点，被杀进程也不丢进度） */
const MAX_SEGMENTS_PER_RUN = 4;
/** 迁移会话断点存储键（geo_dev_settings 键值表） */
const MIGRATION_SESSION_KEY = 'migration_session';

type SessionStage = 'dim' | 'facts' | 'runs' | 'answers';

const SESSION_STAGE_ORDER: SessionStage[] = ['dim', 'facts', 'runs', 'answers'];

const STAGE_LABELS: Record<SessionStage, string> = {
  dim: '维表',
  facts: '事实表',
  runs: '运行明细',
  answers: '引用明细与回答正文',
};

function sessionStagesOf(stage: MigrationStage): SessionStage[] {
  if (stage === 'all') return [...SESSION_STAGE_ORDER];
  if (stage === 'facts') return ['dim', 'facts'];
  return [stage];
}

type MigrationTrigger = 'manual' | 'cron';

interface MigrationBase {
  trigger: MigrationTrigger;
  startedAt: string;
  keepFrom: string;
  factTables: GeoMigrationTableResult[];
  runTables: GeoMigrationTableResult[];
  dimTables: GeoMigrationTableResult[];
  timings: string[];
}

interface MigrationSessionState {
  id: string;
  trigger: MigrationTrigger;
  stages: SessionStage[];
  doneStages: SessionStage[];
  status: 'running' | 'paused' | 'done';
  startedAt: string;
  updatedAt: string;
  insertedRows: number;
  segments: number;
  cursors: {
    dim: Record<string, boolean>;
    facts: Record<string, string>;
    runs: Record<string, string>;
    citations: string;
    texts: string;
  };
}

/** 迁移阶段：all=全部；dim=维表；facts=维表+事实表；runs=运行明细；answers=引用明细+回答正文 */
export type MigrationStage = 'all' | 'dim' | 'facts' | 'runs' | 'answers';
const BATCH_SIZE = 2000;
const DIM_ROW_LIMIT = 200000;
const NEW_RUN_LIMIT = 2000;
const RUN_ID_CHUNK = 100;
const ANSWER_RUN_CHUNK = 20;

const FACT_TABLES = [
  'geo_collection_validity_daily',
  'geo_platform_coverage_daily',
  'geo_opportunity_daily',
  'geo_competitor_mention_gap_daily',
  'geo_conditional_rank_daily',
  'geo_journey_mention_rate_daily',
  'geo_product_attitude_daily',
  'geo_recommendation_win_rate_daily',
  'geo_recommendation_rate_daily',
  'geo_top3_coverage_daily',
  'geo_first_rank_coverage_daily',
  'geo_voice_share_daily',
  'geo_mention_product_day_summary',
  'geo_mention_product_daily',
  'geo_mention_rate',
] as const;

const RUN_MASTER_TABLE = 'geo_mention_runs';

const ANSWER_CITATIONS_TABLE = 'geo_answer_citations';
const ANSWER_TEXTS_TABLE = 'geo_answer_texts';

const RUN_DETAIL_TABLES = [
  'geo_opportunity_answers',
  'geo_opportunity_run',
  'geo_competitor_mention_gap_run',
  'geo_conditional_rank_run',
  'geo_journey_mention_rate_run',
  'geo_product_attitude_run',
  'geo_recommendation_win_rate_run',
  'geo_recommendation_rate_run',
  'geo_top3_coverage_run',
  'geo_first_rank_coverage_run',
  'geo_voice_share_run',
  'geo_mention_run_platforms',
  'geo_mention_run_product',
  'geo_mention_run_concern',
] as const;

const DIM_TABLES = [
  'geo_products',
  'geo_brands',
  'geo_companies',
  'geo_concerns',
  'geo_plans',
  'geo_tasks',
  'geo_mention_product_total_summary',
] as const;

const SOURCE_TABLE_MAP: Record<string, string> = {
  geo_collection_validity_daily: 'report_collection_validity_daily',
  geo_platform_coverage_daily: 'report_platform_coverage_daily',
  geo_opportunity_daily: 'report_opportunity_daily',
  geo_competitor_mention_gap_daily: 'report_competitor_mention_gap_daily',
  geo_conditional_rank_daily: 'report_conditional_rank_daily',
  geo_journey_mention_rate_daily: 'report_journey_mention_rate_daily',
  geo_product_attitude_daily: 'report_product_attitude_daily',
  geo_recommendation_win_rate_daily: 'report_recommendation_win_rate_daily',
  geo_recommendation_rate_daily: 'report_recommendation_rate_daily',
  geo_top3_coverage_daily: 'report_top3_coverage_daily',
  geo_first_rank_coverage_daily: 'report_first_rank_coverage_daily',
  geo_voice_share_daily: 'report_product_voice_share_daily',
  geo_mention_product_day_summary: 'report_mention_product_day_summary',
  geo_mention_product_daily: 'report_mention_product_daily',
  geo_mention_rate: 'report_mention_rate',
  geo_mention_runs: 'report_mention_runs',
  geo_opportunity_run: 'report_opportunity_run',
  geo_competitor_mention_gap_run: 'report_competitor_mention_gap_run',
  geo_conditional_rank_run: 'report_conditional_rank_run',
  geo_journey_mention_rate_run: 'report_journey_mention_rate_run',
  geo_product_attitude_run: 'report_product_attitude_run',
  geo_recommendation_win_rate_run: 'report_recommendation_win_rate_run',
  geo_recommendation_rate_run: 'report_recommendation_rate_run',
  geo_top3_coverage_run: 'report_top3_coverage_run',
  geo_first_rank_coverage_run: 'report_first_rank_coverage_run',
  geo_voice_share_run: 'report_product_voice_share_run',
  geo_mention_run_platforms: 'report_mention_run_platforms',
  geo_mention_run_product: 'report_mention_run_product',
  geo_mention_run_concern: 'report_mention_run_concern',
  geo_opportunity_answers: 'report_opportunity_answers',
  geo_products: 'products',
  geo_brands: 'brands',
  geo_companies: 'companies',
  geo_concerns: 'concerns',
  geo_plans: 'plans',
  geo_tasks: 'tasks',
  geo_mention_product_total_summary: 'report_mention_product_total_summary',
};

function sourceTableOf(table: string): string {
  return SOURCE_TABLE_MAP[table] ?? table;
}

interface SourceConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

const DIM_COLUMN_ALIAS: Record<string, Record<string, string>> = {
  geo_products: { id: 'product_id' },
  geo_brands: { id: 'brand_id' },
  geo_companies: { id: 'company_id' },
  geo_concerns: { id: 'concern_id' },
  geo_plans: { id: 'plan_id' },
  geo_tasks: { id: 'task_id' },
};

function errorDetail(error: unknown): string {
  const parts: string[] = [];
  let cur: unknown = error;
  for (let i = 0; i < 5 && cur instanceof Error; i++) {
    const msg: string = cur.message.length > 200 ? `${cur.message.slice(0, 200)}...` : cur.message;
    if (!parts.includes(msg)) parts.push(msg);
    cur = (cur as { cause?: unknown }).cause;
  }
  return parts.join(' | ') || String(error);
}

/** 源库连接类异常：抛回上层让整个会话暂停续跑，而不是把表标记为失败 */
function isConnectionError(error: unknown): boolean {
  const text = errorDetail(error).toLowerCase();
  return (
    text.includes('econn') ||
    text.includes('connection') ||
    text.includes('protocol_connection_lost') ||
    text.includes('etimedout') ||
    text.includes('socket') ||
    text.includes('closed state')
  );
}

/** 游标只能前进：处理到更早的 run 时不把断点往回拉 */
function advanceRunCursor(current: string, chunk: string[]): string {
  const last = chunk[chunk.length - 1] ?? '';
  return last > current ? last : current;
}

function toPgValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return value.toString();
  if (typeof value === 'object' && !(value instanceof Date)) return JSON.stringify(value);
  return value;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

const extractCitationItems = (
  raw: unknown,
): Array<{ url?: unknown; title?: unknown }> => {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  const items = (parsed as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as Array<{ url?: unknown; title?: unknown }>) : [];
};

const toCitedAt = (value: unknown): Date | null => {
  if (value instanceof Date) return value;
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}[ T]/.test(text)) return null;
  const normalized = text.replace(' ', 'T');
  const parsed = new Date(normalized.includes('+') ? normalized : `${normalized}+08:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

function formatSourceDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

@Injectable()
export class DeveloperService {
  private readonly logger = new Logger(DeveloperService.name);

  /** 同实例内互斥：定时续跑与手动触发不并发执行同一迁移 */
  private migrationRunning = false;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  private async loadSettingsMap(): Promise<Map<string, string>> {
    const rows = await this.db.select().from(geoDevSettings);
    return new Map(rows.map((row: { key: string; value: string }) => [row.key, row.value]));
  }

  private async upsertSetting(key: string, value: string): Promise<void> {
    await this.db
      .insert(geoDevSettings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: geoDevSettings.key,
        set: { value, updatedAt: sql`CURRENT_TIMESTAMP` },
      });
  }

  async isDeveloper(userId: string): Promise<boolean> {
    if (!userId) return false;
    const map = await this.loadSettingsMap();
    const raw = map.get(SETTING_KEYS.developerIds);
    if (!raw) return false;
    try {
      const ids: unknown = JSON.parse(raw);
      return Array.isArray(ids) && ids.includes(userId);
    } catch {
      return false;
    }
  }

  /** 夜间批量重新分析每日只提交一次：平台重复投递同一触发器时返回 false */
  async claimNightlyReanalyze(day: string): Promise<boolean> {
    const map = await this.loadSettingsMap();
    if (map.get(SETTING_KEYS.nightlyReanalyzeDate) === day) return false;
    await this.upsertSetting(SETTING_KEYS.nightlyReanalyzeDate, day);
    return true;
  }

  async releaseNightlyReanalyze(): Promise<void> {
    await this.upsertSetting(SETTING_KEYS.nightlyReanalyzeDate, '');
  }

  async getSettings(): Promise<GeoDevSettings> {
    const map = await this.loadSettingsMap();
    return {
      db: {
        host: map.get(SETTING_KEYS.dbHost) ?? DEFAULT_SOURCE.host,
        port: Number(map.get(SETTING_KEYS.dbPort) ?? DEFAULT_SOURCE.port),
        user: map.get(SETTING_KEYS.dbUser) ?? DEFAULT_SOURCE.user,
        database: map.get(SETTING_KEYS.dbName) ?? DEFAULT_SOURCE.database,
        passwordSet: Boolean(process.env.GEO_MYSQL_PASSWORD),
      },
      advanced: {
        autoRun: (map.get(SETTING_KEYS.advAutoRun) ?? 'true') === 'true',
        useCache: (map.get(SETTING_KEYS.advUseCache) ?? 'true') === 'true',
      },
      promptUpdatedAt: map.get(`${SETTING_KEYS.promptTemplate}_at`) ?? null,
      promptCustomized: map.has(SETTING_KEYS.promptTemplate),
    };
  }

  async saveDbConfig(dto: SaveGeoDevDbConfigDto): Promise<GeoDevDbConfig> {
    if (dto.password) throw new BadRequestException('请通过服务端环境变量配置源库密码');
    await this.upsertSetting(SETTING_KEYS.dbHost, dto.host);
    await this.upsertSetting(SETTING_KEYS.dbPort, String(dto.port));
    await this.upsertSetting(SETTING_KEYS.dbUser, dto.user);
    await this.upsertSetting(SETTING_KEYS.dbName, dto.database);

    return {
      host: dto.host,
      port: dto.port,
      user: dto.user,
      database: dto.database,
      passwordSet: Boolean(process.env.GEO_MYSQL_PASSWORD),
    };
  }

  async saveAdvanced(config: GeoDevAdvancedConfig): Promise<GeoDevAdvancedConfig> {
    await this.upsertSetting(SETTING_KEYS.advAutoRun, String(config.autoRun));
    await this.upsertSetting(SETTING_KEYS.advUseCache, String(config.useCache));
    return config;
  }

  async getPrompt(): Promise<{ content: string | null; customized: boolean; updatedAt: string | null }> {
    const map = await this.loadSettingsMap();
    return {
      content: map.get(SETTING_KEYS.promptTemplate) ?? null,
      customized: map.has(SETTING_KEYS.promptTemplate),
      updatedAt: map.get(`${SETTING_KEYS.promptTemplate}_at`) ?? null,
    };
  }

  private async getSourceConfig(): Promise<SourceConfig> {
    const map = await this.loadSettingsMap();
    return {
      host: map.get(SETTING_KEYS.dbHost) ?? DEFAULT_SOURCE.host,
      port: Number(map.get(SETTING_KEYS.dbPort) ?? DEFAULT_SOURCE.port),
      user: map.get(SETTING_KEYS.dbUser) ?? DEFAULT_SOURCE.user,
      password: process.env.GEO_MYSQL_PASSWORD ?? '',
      database: map.get(SETTING_KEYS.dbName) ?? DEFAULT_SOURCE.database,
    };
  }

  private async connectSource(config: SourceConfig): Promise<mysql.Connection> {
    if (!process.env.GEO_MYSQL_HOST || config.host !== process.env.GEO_MYSQL_HOST ||
        config.port !== Number(process.env.GEO_MYSQL_PORT || 3306) || !config.password)
      throw new BadRequestException('请配置服务器允许的 MySQL 主机、端口与密码');
    return mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      connectTimeout: 8000,
      dateStrings: true,
    });
  }

  async testSourceConnection(): Promise<GeoDbTestResult> {
    const config = await this.getSourceConfig();
    let connection: mysql.Connection | null = null;
    try {
      connection = await this.connectSource(config);
      const [tableRows] = await connection.query<mysql.RowDataPacket[]>(
        `SELECT table_name AS name, IFNULL(table_rows, 0) AS \`rows\`
         FROM information_schema.tables
         WHERE table_schema = ? AND table_type = 'BASE TABLE'
         ORDER BY table_name`,
        [config.database],
      );
      const tables: GeoSourceTableInfo[] = tableRows.map((row) => ({
        name: String(row.name),
        rows: Number(row.rows) || 0,
      }));
      return { ok: true, message: `连接成功：${config.database} @ ${config.host}:${config.port}`, tables };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`源库连接失败 ${config.host}:${config.port} ${message}`);
      return { ok: false, message: `连接失败：${message}`, tables: [] };
    } finally {
      if (connection) await connection.end().catch(() => undefined);
    }
  }

  async runIncrementalMigration(
    trigger: MigrationTrigger,
    stage: MigrationStage = 'all',
    options: { resumeOnly?: boolean } = {},
  ): Promise<GeoIncrementalMigrationResult> {
    const startedAtMs = Date.now();
    const base: MigrationBase = {
      trigger,
      startedAt: new Date(startedAtMs).toISOString(),
      keepFrom: RETENTION_START,
      factTables: [],
      runTables: [],
      dimTables: [],
      timings: [],
    };
    if (this.migrationRunning) {
      return this.finishIncremental(base, {
        ok: false,
        completed: false,
        resumable: true,
        sessionId: '',
        segments: 0,
        insertedRows: 0,
        startedAtMs,
        message: '已有迁移任务正在执行，本次跳过；进度已保存，可稍后继续',
      });
    }
    const config = await this.getSourceConfig();
    if (!config.host || !config.database) {
      return this.finishIncremental(base, {
        ok: false,
        completed: false,
        resumable: false,
        sessionId: '',
        segments: 0,
        insertedRows: 0,
        startedAtMs,
        message: '源数据库连接未配置，请先在「数据库连接」中保存配置',
      });
    }
    const requested = sessionStagesOf(stage);
    this.migrationRunning = true;
    try {
      let session = await this.loadMigrationSession();
      let insertedRows = 0;
      let segments = 0;
      let failure: string | null = null;
      let resumedThisCall = false;
      if (session && session.status !== 'done') {
        resumedThisCall = true;
        base.trigger = session.trigger;
        const resumed = await this.runSessionSegments(session, config, base);
        insertedRows += resumed.insertedRows;
        segments += resumed.segments;
        failure = resumed.failure;
      }
      const current = session;
      const unfinished = current !== null && current.status !== 'done';
      // 只有“本次调用刚把上次未完成会话续跑完”才算已覆盖；上次已完成的会话不能挡掉新会话
      const covered =
        resumedThisCall &&
        current !== null &&
        current.status === 'done' &&
        requested.every((item) => current.stages.includes(item));
      if (!options.resumeOnly && !failure && !unfinished && !covered) {
        session = this.createMigrationSession(trigger, requested);
        const fresh = await this.runSessionSegments(session, config, base);
        insertedRows += fresh.insertedRows;
        segments += fresh.segments;
        failure = fresh.failure;
      }
      const finalSession = session;
      const completed = finalSession !== null && finalSession.status === 'done';
      const failedTables = [...base.factTables, ...base.runTables, ...base.dimTables].filter(
        (row) => !row.ok,
      );
      const ok = !failure && failedTables.length === 0;
      const remaining = finalSession
        ? finalSession.stages.filter((item) => !finalSession.doneStages.includes(item))
        : [];
      const timing = `；本次续跑 ${segments} 段（每段预算 ${Math.round(
        MIGRATION_SOFT_TIMEOUT_MS / 1000,
      )} 秒）`;
      const message = failure
        ? `迁移执行异常：${failure}；进度已保存，将自动续跑${timing}`
        : failedTables.length
          ? `${failedTables.length} 张表同步失败；进度已保存，下次执行继续${timing}`
          : completed
            ? `本次补齐 ${insertedRows} 行（全量保留），迁移已全部完成${timing}`
            : `本次补齐 ${insertedRows} 行（全量保留）；未完成部分已保存进度，将自动续跑（剩余阶段：${
                remaining.map((item) => STAGE_LABELS[item]).join('、') || '无'
              }）${timing}`;
      return this.finishIncremental(base, {
        ok,
        completed,
        resumable: !completed,
        sessionId: finalSession?.id ?? '',
        segments,
        insertedRows,
        startedAtMs,
        message,
      });
    } finally {
      this.migrationRunning = false;
    }
  }

  /** 续跑上次未完成的迁移；没有未完成会话时返回 null（不会开新会话、不写迁移日志） */
  async resumeUnfinishedMigration(): Promise<GeoIncrementalMigrationResult | null> {
    const session = await this.loadMigrationSession();
    if (!session || session.status === 'done') return null;
    return this.runIncrementalMigration('cron', 'all', { resumeOnly: true });
  }

  private async loadMigrationSession(): Promise<MigrationSessionState | null> {
    const map = await this.loadSettingsMap();
    const raw = map.get(MIGRATION_SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const value = parsed as Partial<MigrationSessionState>;
      if (typeof value.id !== 'string' || !Array.isArray(value.stages)) return null;
      const cursors: Partial<MigrationSessionState['cursors']> = value.cursors ?? {};
      const stages = value.stages.filter((item): item is SessionStage =>
        SESSION_STAGE_ORDER.includes(item),
      );
      const doneStages = (value.doneStages ?? []).filter((item): item is SessionStage =>
        SESSION_STAGE_ORDER.includes(item),
      );
      return {
        id: value.id,
        trigger: value.trigger === 'cron' ? 'cron' : 'manual',
        stages,
        doneStages,
        status: value.status === 'done' ? 'done' : value.status === 'paused' ? 'paused' : 'running',
        startedAt: value.startedAt ?? new Date().toISOString(),
        updatedAt: value.updatedAt ?? new Date().toISOString(),
        insertedRows: Number(value.insertedRows ?? 0),
        segments: Number(value.segments ?? 0),
        cursors: {
          dim: cursors.dim ?? {},
          facts: cursors.facts ?? {},
          runs: cursors.runs ?? {},
          citations: cursors.citations ?? '',
          texts: cursors.texts ?? '',
        },
      };
    } catch {
      return null;
    }
  }

  private async saveMigrationSession(session: MigrationSessionState): Promise<void> {
    session.updatedAt = new Date().toISOString();
    await this.upsertSetting(MIGRATION_SESSION_KEY, JSON.stringify(session));
  }

  private createMigrationSession(
    trigger: MigrationTrigger,
    stages: SessionStage[],
  ): MigrationSessionState {
    const now = new Date();
    return {
      id: `${now.toISOString().replace(/[-:.]/g, '')}-${trigger}`,
      trigger,
      stages,
      doneStages: [],
      status: 'running',
      startedAt: now.toISOString(),
      updatedAt: now.toISOString(),
      insertedRows: 0,
      segments: 0,
      cursors: { dim: {}, facts: {}, runs: {}, citations: '', texts: '' },
    };
  }

  private async runSessionSegments(
    session: MigrationSessionState,
    config: SourceConfig,
    base: MigrationBase,
  ): Promise<{ insertedRows: number; segments: number; failure: string | null }> {
    let insertedRows = 0;
    let segments = 0;
    let failure: string | null = null;
    while (segments < MAX_SEGMENTS_PER_RUN && session.status !== 'done') {
      segments += 1;
      session.segments += 1;
      const outcome = await this.runSegment(session, config, base);
      insertedRows += outcome.insertedRows;
      session.insertedRows += outcome.insertedRows;
      if (outcome.failure) {
        failure = outcome.failure;
        session.status = 'paused';
        break;
      }
      if (outcome.paused) break;
    }
    await this.saveMigrationSession(session);
    this.logger.log(
      `迁移会话 ${session.id} 本次 ${segments} 段，累计补齐 ${session.insertedRows} 行，状态 ${session.status}`,
    );
    return { insertedRows, segments, failure };
  }

  private async runSegment(
    session: MigrationSessionState,
    config: SourceConfig,
    base: MigrationBase,
  ): Promise<{ insertedRows: number; paused: boolean; failure: string | null }> {
    const segmentStartMs = Date.now();
    const overBudget = (): boolean => Date.now() - segmentStartMs > MIGRATION_SOFT_TIMEOUT_MS;
    let connection: mysql.Connection | null = null;
    let insertedRows = 0;
    let paused = false;
    try {
      connection = await this.connectSource(config);
    } catch (error) {
      const detail = errorDetail(error);
      this.logger.warn(`增量迁移连接源库失败 ${detail}`);
      return { insertedRows: 0, paused: true, failure: `连接源库失败：${detail}` };
    }
    try {
      for (const stage of session.stages) {
        if (session.doneStages.includes(stage)) continue;
        if (overBudget()) {
          paused = true;
          break;
        }
        const stageStartMs = Date.now();
        let stageInserted = 0;
        let touchedRunIds: string[] = [];
        if (stage === 'dim') {
          const outcome = await this.runDimStage(connection, session, base, overBudget);
          stageInserted = outcome.insertedRows;
          paused = outcome.paused;
        } else if (stage === 'facts') {
          const outcome = await this.runFactsStage(connection, session, base, overBudget);
          stageInserted = outcome.insertedRows;
          paused = outcome.paused;
        } else if (stage === 'runs') {
          const outcome = await this.runRunsStage(connection, session, base, overBudget);
          stageInserted = outcome.insertedRows;
          touchedRunIds = outcome.touchedRunIds;
          paused = outcome.paused;
        } else {
          const outcome = await this.runAnswersStage(
            connection,
            session,
            base,
            touchedRunIds,
            overBudget,
          );
          stageInserted = outcome.insertedRows;
          paused = outcome.paused;
        }
        insertedRows += stageInserted;
        base.timings.push(
          `${STAGE_LABELS[stage]} ${Math.round((Date.now() - stageStartMs) / 1000)}s/${stageInserted} 行`,
        );
        this.logger.log(
          `迁移阶段 ${STAGE_LABELS[stage]} 用时 ${Date.now() - stageStartMs}ms，补齐 ${stageInserted} 行`,
        );
        if (paused) break;
        session.doneStages.push(stage);
        await this.saveMigrationSession(session);
      }
      session.status = paused ? 'paused' : 'done';
    } catch (error) {
      const detail = errorDetail(error);
      this.logger.error(`增量迁移执行异常 ${detail}`);
      session.status = 'paused';
      return { insertedRows, paused: true, failure: detail };
    } finally {
      if (connection) await connection.end().catch(() => undefined);
    }
    return { insertedRows, paused, failure: null };
  }

  private async runDimStage(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean }> {
    let insertedRows = 0;
    for (const table of DIM_TABLES) {
      if (session.cursors.dim[table]) continue;
      if (overBudget()) return { insertedRows, paused: true };
      const result = await this.syncDimTable(connection, table);
      base.dimTables.push(result);
      insertedRows += result.rows;
      if (result.ok) {
        session.cursors.dim[table] = true;
        await this.saveMigrationSession(session);
      }
    }
    return { insertedRows, paused: false };
  }

  private async runFactsStage(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean }> {
    let insertedRows = 0;
    for (const table of FACT_TABLES) {
      const outcome = await this.syncFactTable(connection, table, session, overBudget);
      base.factTables.push(outcome.result);
      insertedRows += outcome.insertedRows;
      if (outcome.paused) return { insertedRows, paused: true };
    }
    return { insertedRows, paused: false };
  }

  private async runRunsStage(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean; touchedRunIds: string[] }> {
    let insertedRows = 0;
    let paused = false;
    const touchedRunIds = new Set<string>();
    const [sourceRuns] = await connection.query<mysql.RowDataPacket[]>(
      `SELECT run_id FROM ${sourceTableOf(RUN_MASTER_TABLE)}
       WHERE run_created_at >= ? ORDER BY run_created_at ASC, run_id ASC`,
      [`${RETENTION_START} 00:00:00`],
    );
    const allRunIds = sourceRuns.map((row) => String(row.run_id)).slice(0, NEW_RUN_LIMIT);
    if (!allRunIds.length) {
      base.runTables.push({ table: RUN_MASTER_TABLE, ok: true, rows: 0, message: '源库暂无采集运行' });
      return { insertedRows: 0, paused: false, touchedRunIds: [] };
    }
    for (const table of [RUN_MASTER_TABLE, ...RUN_DETAIL_TABLES]) {
      if (paused) break;
      const cursor = session.cursors.runs[table] ?? '';
      const startIndex = cursor ? allRunIds.indexOf(cursor) + 1 : 0;
      const candidates = allRunIds.slice(startIndex);
      if (!candidates.length) continue;
      if (overBudget()) {
        paused = true;
        break;
      }
      const outcome = await this.syncRunTable(connection, table, candidates, cursor, session, overBudget);
      base.runTables.push(outcome.result);
      insertedRows += outcome.insertedRows;
      for (const id of outcome.touchedRunIds) touchedRunIds.add(id);
      if (outcome.paused) paused = true;
    }
    return { insertedRows, paused, touchedRunIds: [...touchedRunIds] };
  }

  private async runAnswersStage(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    touchedRunIds: string[],
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean }> {
    const citations = await this.syncAnswerCitations(
      connection,
      session,
      base,
      touchedRunIds,
      overBudget,
    );
    if (citations.paused) return { insertedRows: citations.insertedRows, paused: true };
    const texts = await this.syncAnswerTexts(connection, session, base, touchedRunIds, overBudget);
    return { insertedRows: citations.insertedRows + texts.insertedRows, paused: texts.paused };
  }

  private async finishIncremental(
    base: MigrationBase,
    params: {
      ok: boolean;
      completed: boolean;
      resumable: boolean;
      sessionId: string;
      segments: number;
      insertedRows: number;
      startedAtMs: number;
      message: string;
    },
  ): Promise<GeoIncrementalMigrationResult> {
    const durationMs = Date.now() - params.startedAtMs;
    const label = base.trigger === 'cron' ? '[定时]' : '[手动]';
    const timing = base.timings.length ? `；阶段耗时：${base.timings.join('、')}` : '';
    const message = `${params.message}${timing}`;
    const sourceLabel = (await this.getSourceConfig())?.database ?? '';
    if (sourceLabel) {
      await this.db
        .insert(geoMigrationLogs)
        .values({
          sourceLabel,
          tables: [
            ...base.factTables.map((r) => r.table),
            ...base.runTables.map((r) => r.table),
            ...base.dimTables.map((r) => r.table),
          ],
          totalRows: params.insertedRows,
          ok: params.ok,
          message: `${label} ${message}`,
        })
        .catch((error: unknown) => this.logger.warn(`迁移日志写入失败 ${String(error)}`));
    }
    return {
      ok: params.ok,
      completed: params.completed,
      resumable: params.resumable,
      sessionId: params.sessionId,
      segments: params.segments,
      trigger: base.trigger,
      message,
      startedAt: base.startedAt,
      durationMs,
      insertedRows: params.insertedRows,
      cleanedRows: 0,
      keepFrom: base.keepFrom,
      factTables: base.factTables,
      runTables: base.runTables,
      dimTables: base.dimTables,
    };
  }

  private async getCommonColumns(
    connection: mysql.Connection,
    table: string,
  ): Promise<Array<{ name: string; target: string; kind: string }>> {
    const [sourceColumnRows] = await connection.query<mysql.RowDataPacket[]>(
      `SELECT column_name AS col_name, data_type AS col_type FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position`,
      [sourceTableOf(table)],
    );
    const aliasMap = DIM_COLUMN_ALIAS[table] ?? {};
    const sourceColumns = sourceColumnRows.map((row) => {
      const name = String(row.col_name);
      const kind = String(row.col_type);
      return {
        name,
        target: aliasMap[name] ?? name,
        kind: ['date', 'datetime', 'timestamp'].includes(kind) ? kind : '',
      };
    });
    const targetColumnRows = await this.db.execute<{ column_name: string }>(
      sql`select a.attname as column_name
          from pg_attribute a
          join pg_class c on a.attrelid = c.oid
          where c.relname = ${table} and a.attnum > 0 and not a.attisdropped
          order by a.attnum`,
    );
    const targetNames = new Set(targetColumnRows.map((row) => row.column_name));
    const common = sourceColumns.filter((c) => targetNames.has(c.target));
    if (!common.length) {
      this.logger.warn(
        `列交集为空 ${table}: 源表(${sourceTableOf(table)})列数=${sourceColumns.length} 目标列数=${targetColumnRows.length}`,
      );
    }
    return common;
  }

  private async fetchRows(
    connection: mysql.Connection,
    table: string,
    columns: Array<{ name: string; kind: string }>,
    whereSql: string,
    args: unknown[],
    offset: number,
  ): Promise<unknown[][]> {
    const columnList = columns.map((c) => `\`${c.name}\``).join(', ');
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      `SELECT ${columnList} FROM \`${sourceTableOf(table)}\` WHERE ${whereSql} ORDER BY ${columns[0].name} LIMIT ${BATCH_SIZE} OFFSET ${offset}`,
      args,
    );
    return rows.map((row) =>
      columns.map((c) => {
        const raw = row[c.name];
        if ((c.kind === 'datetime' || c.kind === 'timestamp') && typeof raw === 'string' && raw) {
          return new Date(raw.replace(' ', 'T') + '+08:00').toISOString();
        }
        return toPgValue(raw);
      }),
    );
  }

  private async insertBatch(
    tx: { execute: (query: ReturnType<typeof sql>) => Promise<unknown[]> },
    table: string,
    columns: Array<{ name: string; target: string }>,
    batch: unknown[][],
  ): Promise<void> {
    const columnList = sql.join(
      columns.map((c) => sql.identifier(c.target)),
      sql`, `,
    );
    const rowSqls = batch.map((values) => sql`(${sql.join(values.map((v) => sql`${v}`), sql`, `)})`);
    // 单条 INSERT 的参数上限 65535，按列数拆批
    const rowsPerInsert = Math.max(1, Math.floor(60000 / Math.max(columns.length, 1)));
    for (let i = 0; i < rowSqls.length; i += rowsPerInsert) {
      const chunk = rowSqls.slice(i, i + rowsPerInsert);
      await tx.execute(
        sql`insert into ${sql.identifier(table)} (${columnList}) values ${sql.join(chunk, sql`, `)}`,
      );
    }
  }

  private async syncFactTable(
    connection: mysql.Connection,
    table: string,
    session: MigrationSessionState,
    overBudget: () => boolean,
  ): Promise<{ result: GeoMigrationTableResult; insertedRows: number; paused: boolean }> {
    const cursor = session.cursors.facts[table] ?? '';
    try {
      const columns = await this.getCommonColumns(connection, table);
      if (!columns.length) {
        return {
          result: { table, ok: false, rows: 0, message: '源表与目标表没有共同列' },
          insertedRows: 0,
          paused: false,
        };
      }
      const from = cursor || RETENTION_START;
      const sourceFilter = cursor ? 'stat_date > ?' : 'stat_date >= ?';
      const [sourceDateRows] = await connection.query<mysql.RowDataPacket[]>(
        `SELECT stat_date AS d, COUNT(*) AS c FROM \`${sourceTableOf(table)}\` WHERE ${sourceFilter} GROUP BY stat_date ORDER BY d`,
        [from],
      );
      const sourceCounts = new Map(
        sourceDateRows.map((row) => [formatSourceDate(row.d), Number(row.c)]),
      );
      const targetDateRows = cursor
        ? await this.db.execute<{ d: string; c: number | string }>(
            sql`select stat_date::text as d, count(*) as c from ${sql.identifier(table)} where stat_date > ${cursor} group by stat_date`,
          )
        : await this.db.execute<{ d: string; c: number | string }>(
            sql`select stat_date::text as d, count(*) as c from ${sql.identifier(table)} where stat_date >= ${RETENTION_START} group by stat_date`,
          );
      const targetCounts = new Map(targetDateRows.map((row) => [row.d, Number(row.c)]));
      const missing = [...sourceCounts.entries()]
        .filter(([date, count]) => (targetCounts.get(date) ?? 0) !== count)
        .map(([date]) => date);
      if (!missing.length) {
        return {
          result: { table, ok: true, rows: 0, dates: [], message: '已是最新，无缺失日期' },
          insertedRows: 0,
          paused: false,
        };
      }
      let inserted = 0;
      let synced = 0;
      let paused = false;
      for (const date of missing) {
        if (overBudget()) {
          paused = true;
          break;
        }
        await this.db.transaction(async (tx) => {
          await tx.execute(sql`delete from ${sql.identifier(table)} where stat_date = ${date}`);
          let offset = 0;
          while (true) {
            const batch = await this.fetchRows(connection, table, columns, 'stat_date = ?', [date], offset);
            if (!batch.length) break;
            await this.insertBatch(tx, table, columns, batch);
            inserted += batch.length;
            offset += BATCH_SIZE;
          }
        });
        synced += 1;
        session.cursors.facts[table] = date;
        await this.saveMigrationSession(session);
      }
      const firstDate = missing[0];
      const lastDate = missing[synced > 0 ? synced - 1 : 0];
      const range = synced > 1 && lastDate ? `${firstDate} ~ ${lastDate}` : firstDate;
      const message = paused
        ? `已对齐 ${synced}/${missing.length} 天（${range}）共 ${inserted} 行，预算用尽下次续跑`
        : `对齐 ${synced} 天（${range}）共 ${inserted} 行`;
      return {
        result: { table, ok: true, rows: inserted, dates: missing.slice(0, synced), message },
        insertedRows: inserted,
        paused,
      };
    } catch (error) {
      if (isConnectionError(error)) throw error;
      const detail = errorDetail(error);
      this.logger.warn(`事实表 ${table} 增量失败 ${detail}`);
      return { result: { table, ok: false, rows: 0, message: detail }, insertedRows: 0, paused: false };
    }
  }

  private async syncRunTable(
    connection: mysql.Connection,
    table: string,
    candidates: string[],
    cursor: string,
    session: MigrationSessionState,
    overBudget: () => boolean,
  ): Promise<{
    result: GeoMigrationTableResult;
    insertedRows: number;
    touchedRunIds: string[];
    paused: boolean;
  }> {
    try {
      const columns = await this.getCommonColumns(connection, table);
      if (!columns.length) {
        return {
          result: { table, ok: false, rows: 0, message: '源表与目标表没有共同列' },
          insertedRows: 0,
          touchedRunIds: [],
          paused: false,
        };
      }
      const compareStart = Date.now();
      const pending = new Set(await this.filterPendingRuns(connection, table, candidates, cursor));
      this.logger.log(
        `运行表 ${table} 逐 run 对比 ${Date.now() - compareStart}ms 待补 ${pending.size} 个`,
      );
      let inserted = 0;
      let synced = 0;
      let paused = false;
      const touched: string[] = [];
      for (let index = 0; index < candidates.length; index += RUN_ID_CHUNK) {
        if (overBudget()) {
          paused = true;
          break;
        }
        const chunk = candidates.slice(index, index + RUN_ID_CHUNK);
        const chunkPending = chunk.filter((id) => pending.has(id));
        if (chunkPending.length) {
          inserted += await this.syncRunChunk(connection, table, columns, chunkPending);
          synced += chunkPending.length;
          touched.push(...chunkPending);
        }
        session.cursors.runs[table] = chunk[chunk.length - 1] ?? cursor;
        await this.saveMigrationSession(session);
      }
      const message = paused
        ? `已同步 ${synced} 个待补运行的 ${inserted} 行，预算用尽下次续跑`
        : synced
          ? `同步 ${synced} 个待补运行的 ${inserted} 行`
          : '已与该表对齐，跳过';
      return {
        result: { table, ok: true, rows: inserted, message },
        insertedRows: inserted,
        touchedRunIds: touched,
        paused,
      };
    } catch (error) {
      if (isConnectionError(error)) throw error;
      const detail = errorDetail(error);
      this.logger.warn(`运行明细表 ${table} 增量失败 ${detail}`);
      return {
        result: { table, ok: false, rows: 0, message: detail },
        insertedRows: 0,
        touchedRunIds: [],
        paused: false,
      };
    }
  }

  /** 单个分块（≤RUN_ID_CHUNK 个 run）的删除+重建，事务内原子完成，失败则整块回滚重试 */
  private async syncRunChunk(
    connection: mysql.Connection,
    table: string,
    columns: Array<{ name: string; target: string; kind: string }>,
    chunk: string[],
  ): Promise<number> {
    const placeholders = chunk.map(() => '?').join(', ');
    let inserted = 0;
    await this.db.transaction(async (tx) => {
      const idList = sql.join(chunk.map((id) => sql`${id}`), sql`, `);
      await tx.execute(sql`delete from ${sql.identifier(table)} where run_id in (${idList})`);
      let offset = 0;
      while (true) {
        const batch = await this.fetchRows(
          connection,
          table,
          columns,
          `run_id IN (${placeholders})`,
          chunk,
          offset,
        );
        if (!batch.length) break;
        await this.insertBatch(tx, table, columns, batch);
        inserted += batch.length;
        offset += BATCH_SIZE;
      }
    });
    return inserted;
  }

  private async filterPendingRuns(
    connection: mysql.Connection,
    table: string,
    runIds: string[],
    afterRunId: string,
  ): Promise<string[]> {
    if (!runIds.length) return [];
    // 续跑时只扫游标之后的 run：源库与平台各一条范围分组，不再整表扫
    const sourceSql = afterRunId
      ? `SELECT run_id, COUNT(*) AS c FROM \`${sourceTableOf(table)}\` WHERE run_id > ? GROUP BY run_id`
      : `SELECT run_id, COUNT(*) AS c FROM \`${sourceTableOf(table)}\` GROUP BY run_id`;
    const [sourceRows] = afterRunId
      ? await connection.query<mysql.RowDataPacket[]>(sourceSql, [afterRunId])
      : await connection.query<mysql.RowDataPacket[]>(sourceSql);
    const targetRows = afterRunId
      ? await this.db.execute<{ run_id: string; c: number | string }>(
          sql`select run_id, count(*) as c from ${sql.identifier(table)} where run_id > ${afterRunId} group by run_id`,
        )
      : await this.db.execute<{ run_id: string; c: number | string }>(
          sql`select run_id, count(*) as c from ${sql.identifier(table)} group by run_id`,
        );
    const sourceCounts = new Map(sourceRows.map((row) => [String(row.run_id), Number(row.c)]));
    const targetCounts = new Map(targetRows.map((row) => [row.run_id, Number(row.c)]));
    return runIds.filter((id) => (sourceCounts.get(id) ?? 0) !== (targetCounts.get(id) ?? 0));
  }

  /**
   * 同步 AI 回答引用明细（geo_answer_citations）：
   * 目标运行 = 新增运行 ∪ 已在 run_product 但尚无引用记录的运行；
   * 数据源 = task_unit_attempts.citations JSON 的 items（仅最新有效尝试）；同一尝试重复 URL 只保留一行。
   */
  private async syncAnswerCitations(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    newRunIds: string[],
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean }> {
    const cursor = session.cursors.citations;
    try {
      const missingRows = cursor
        ? await this.db.execute<{ run_id: string }>(
            sql`select p.run_id from (select distinct run_id from geo_mention_run_product) p
                where p.run_id > ${cursor}
                  and not exists (select 1 from geo_answer_citations c where c.run_id = p.run_id)
                order by p.run_id
                limit ${NEW_RUN_LIMIT}`,
          )
        : await this.db.execute<{ run_id: string }>(
            sql`select p.run_id from (select distinct run_id from geo_mention_run_product) p
                where not exists (select 1 from geo_answer_citations c where c.run_id = p.run_id)
                order by p.run_id
                limit ${NEW_RUN_LIMIT}`,
          );
      const targets = [
        ...new Set([...newRunIds, ...missingRows.map((row) => row.run_id)]),
      ].sort();
      if (!targets.length) {
        base.runTables.push({
          table: ANSWER_CITATIONS_TABLE,
          ok: true,
          rows: 0,
          message: '引用明细无新增',
        });
        return { insertedRows: 0, paused: false };
      }
      let inserted = 0;
      let paused = false;
      for (let i = 0; i < targets.length; i += ANSWER_RUN_CHUNK) {
        if (overBudget()) {
          paused = true;
          break;
        }
        const chunk = targets.slice(i, i + ANSWER_RUN_CHUNK);
        const placeholders = chunk.map(() => '?').join(', ');
        const [attemptRows] = await connection.query<mysql.RowDataPacket[]>(
          `SELECT a.id AS attempt_id, a.unit_id, u.run_id, u.platform, a.citations, a.created_at
           FROM task_run_units u
           JOIN task_unit_attempts a ON a.unit_id = u.id AND a.attempt_no = u.latest_attempt_no
           WHERE a.status = 'completed' AND u.run_id IN (${placeholders})
           ORDER BY u.run_id`,
          chunk,
        );
        const values: Array<typeof geoAnswerCitations.$inferInsert> = [];
        const seen = new Set<string>();
        for (const row of attemptRows) {
          const attemptId = String(row.attempt_id ?? '');
          const runId = String(row.run_id ?? '');
          const unitId =
            row.unit_id === null || row.unit_id === undefined
              ? null
              : String(row.unit_id);
          const platform =
            row.platform === null || row.platform === undefined
              ? null
              : String(row.platform);
          const citedAt = toCitedAt(row.created_at);
          for (const item of extractCitationItems(row.citations)) {
            const url = typeof item.url === 'string' ? item.url.trim() : '';
            if (!/^https?:\/\//i.test(url)) continue;
            const key = `${attemptId}|${url}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const title =
              typeof item.title === 'string' ? item.title.trim().slice(0, 500) : '';
            values.push({
              runId,
              attemptId,
              unitId,
              platform,
              url,
              title: title || null,
              citedAt,
            });
          }
        }
        await this.db.transaction(async (tx) => {
          const idList = sql.join(chunk.map((id) => sql`${id}`), sql`, `);
          await tx.execute(
            sql`delete from geo_answer_citations where run_id in (${idList})`,
          );
          for (let j = 0; j < values.length; j += BATCH_SIZE) {
            await tx.insert(geoAnswerCitations).values(values.slice(j, j + BATCH_SIZE));
          }
        });
        inserted += values.length;
        session.cursors.citations = advanceRunCursor(session.cursors.citations, chunk);
        await this.saveMigrationSession(session);
      }
      base.runTables.push({
        table: ANSWER_CITATIONS_TABLE,
        ok: true,
        rows: inserted,
        message: paused
          ? `已同步 ${inserted} 条引用明细，预算用尽下次续跑`
          : `同步 ${targets.length} 个运行的 ${inserted} 条引用明细`,
      });
      return { insertedRows: inserted, paused };
    } catch (error) {
      if (isConnectionError(error)) throw error;
      const detail = errorDetail(error);
      this.logger.warn(`引用明细同步失败 ${detail}`);
      base.runTables.push({ table: ANSWER_CITATIONS_TABLE, ok: false, rows: 0, message: detail });
      return { insertedRows: 0, paused: false };
    }
  }

  /**
   * 同步 AI 回答正文（geo_answer_texts）：供报告问题卡选择真实原文摘录。
   * 目标运行 = 新增运行 ∪ 已在 run_product 但尚无正文记录的运行；
   * 正文来自 task_unit_attempts.answer，问题文本来自 prompts 表；按 run 分块 delete+insert 幂等。
   */
  private async syncAnswerTexts(
    connection: mysql.Connection,
    session: MigrationSessionState,
    base: MigrationBase,
    newRunIds: string[],
    overBudget: () => boolean,
  ): Promise<{ insertedRows: number; paused: boolean }> {
    const cursor = session.cursors.texts;
    try {
      const missingRows = cursor
        ? await this.db.execute<{ run_id: string }>(
            sql`select p.run_id from (select distinct run_id from geo_mention_run_product) p
                where p.run_id > ${cursor}
                  and not exists (select 1 from geo_answer_texts t where t.run_id = p.run_id)
                order by p.run_id
                limit ${NEW_RUN_LIMIT}`,
          )
        : await this.db.execute<{ run_id: string }>(
            sql`select p.run_id from (select distinct run_id from geo_mention_run_product) p
                where not exists (select 1 from geo_answer_texts t where t.run_id = p.run_id)
                order by p.run_id
                limit ${NEW_RUN_LIMIT}`,
          );
      const targets = [
        ...new Set([...newRunIds, ...missingRows.map((row) => row.run_id)]),
      ].sort();
      if (!targets.length) {
        base.runTables.push({
          table: ANSWER_TEXTS_TABLE,
          ok: true,
          rows: 0,
          message: '回答正文无新增',
        });
        return { insertedRows: 0, paused: false };
      }
      let inserted = 0;
      let paused = false;
      for (let i = 0; i < targets.length; i += ANSWER_RUN_CHUNK) {
        if (overBudget()) {
          paused = true;
          break;
        }
        const chunk = targets.slice(i, i + ANSWER_RUN_CHUNK);
        const placeholders = chunk.map(() => '?').join(', ');
        const [attemptRows] = await connection.query<mysql.RowDataPacket[]>(
          `SELECT a.id AS attempt_id, a.unit_id, u.run_id, u.platform, u.prompt_id,
                  p.text AS question, a.answer, a.created_at
           FROM task_run_units u
           JOIN task_unit_attempts a ON a.unit_id = u.id AND a.attempt_no = u.latest_attempt_no
           LEFT JOIN prompts p ON p.id = u.prompt_id
           WHERE a.status = 'completed' AND u.run_id IN (${placeholders})
           ORDER BY u.run_id`,
          chunk,
        );
        const values: Array<typeof geoAnswerTexts.$inferInsert> = [];
        const seen = new Set<string>();
        for (const row of attemptRows) {
          const attemptId = String(row.attempt_id ?? '');
          const answer = typeof row.answer === 'string' ? row.answer : '';
          if (!attemptId || !answer) continue;
          if (seen.has(attemptId)) continue;
          seen.add(attemptId);
          const runId = String(row.run_id ?? '');
          const unitId =
            row.unit_id === null || row.unit_id === undefined
              ? null
              : String(row.unit_id);
          const platform =
            row.platform === null || row.platform === undefined
              ? null
              : String(row.platform);
          const promptId =
            row.prompt_id === null || row.prompt_id === undefined
              ? null
              : String(row.prompt_id);
          const question =
            typeof row.question === 'string' ? row.question.slice(0, 500) : null;
          values.push({
            runId,
            attemptId,
            unitId,
            platform,
            promptId,
            question,
            answer,
            citedAt: toCitedAt(row.created_at),
          });
        }
        await this.db.transaction(async (tx) => {
          const idList = sql.join(chunk.map((id) => sql`${id}`), sql`, `);
          await tx.execute(
            sql`delete from geo_answer_texts where run_id in (${idList})`,
          );
          for (let j = 0; j < values.length; j += BATCH_SIZE) {
            await tx.insert(geoAnswerTexts).values(values.slice(j, j + BATCH_SIZE));
          }
        });
        inserted += values.length;
        session.cursors.texts = advanceRunCursor(session.cursors.texts, chunk);
        await this.saveMigrationSession(session);
      }
      base.runTables.push({
        table: ANSWER_TEXTS_TABLE,
        ok: true,
        rows: inserted,
        message: paused
          ? `已同步 ${inserted} 条回答正文，预算用尽下次续跑`
          : `同步 ${targets.length} 个运行的 ${inserted} 条回答正文`,
      });
      return { insertedRows: inserted, paused };
    } catch (error) {
      if (isConnectionError(error)) throw error;
      const detail = errorDetail(error);
      this.logger.warn(`回答正文同步失败 ${detail}`);
      base.runTables.push({ table: ANSWER_TEXTS_TABLE, ok: false, rows: 0, message: detail });
      return { insertedRows: 0, paused: false };
    }
  }

  private async syncDimTable(
    connection: mysql.Connection,
    table: string,
  ): Promise<GeoMigrationTableResult> {
    try {
      const [countRows] = await connection.query<mysql.RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM \`${sourceTableOf(table)}\``,
      );
      const total = Number(countRows[0]?.total ?? 0);
      if (total > DIM_ROW_LIMIT) {
        return { table, ok: false, rows: 0, message: `源表 ${total} 行，超过上限 ${DIM_ROW_LIMIT} 行` };
      }
      const columns = await this.getCommonColumns(connection, table);
      if (!columns.length) {
        return { table, ok: false, rows: 0, message: '源表与目标表没有共同列' };
      }
      let inserted = 0;
      await this.db.transaction(async (tx) => {
        await tx.execute(sql`delete from ${sql.identifier(table)}`);
        let offset = 0;
        while (true) {
          const batch = await this.fetchRows(connection, table, columns, '1=1', [], offset);
          if (!batch.length) break;
          await this.insertBatch(tx, table, columns, batch);
          inserted += batch.length;
          offset += BATCH_SIZE;
        }
      });
      return { table, ok: true, rows: inserted, message: `全量替换 ${inserted} 行` };
    } catch (error) {
      const detail = errorDetail(error);
      this.logger.warn(`维表 ${table} 同步失败 ${detail}`);
      return { table, ok: false, rows: 0, message: detail };
    }
  }

  async getMigrationLogs(): Promise<GeoMigrationLog[]> {
    const rows = await this.db
      .select()
      .from(geoMigrationLogs)
      .orderBy(desc(geoMigrationLogs.createdAt))
      .limit(20);
    return rows.map((row) => ({
      id: row.id,
      sourceLabel: row.sourceLabel,
      tables: isStringArray(row.tables) ? row.tables : [],
      totalRows: row.totalRows,
      ok: row.ok,
      message: row.message,
      createdAt: new Date(row.createdAt).toISOString(),
    }));
  }
}
