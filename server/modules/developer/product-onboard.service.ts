import { BadRequestException, Injectable, Inject, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CapabilityService, DRIZZLE_DATABASE } from '@lark-apaas/fullstack-nestjs-core';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { RowDataPacket } from 'mysql2/promise';
import mysql from 'mysql2/promise';
import { geoDevSettings } from '@server/database/schema';
import type {
  GeoOnboardConcernPlanItem,
  GeoOnboardExecuteResult,
  GeoOnboardOptions,
  GeoOnboardPreviewRequest,
  GeoOnboardPreviewResult,
  GeoOnboardProductOption,
  GeoOnboardPromptOption,
  GeoOnboardRecognizeRequest,
  GeoOnboardRecognizeResult,
} from '@shared/api.interface';

const DEFAULT_TEMPLATE_PRODUCT = '示例组G口服液';
const CONFIRM_TTL_MS = 5 * 60 * 1000;

/** 模板中允许复制的普通指标类型（metric_config 固定 {}） */
const SIMPLE_TYPE_SUFFIX: Record<number, string> = {
  0: '产品提及率',
  1: '问题覆盖率',
  2: '跨平台覆盖度',
  5: '主题／意图提及率',
  6: '明确推荐率',
  7: '有条件平均排名',
  8: 'Top-3 推荐覆盖率',
  9: '首位推荐覆盖率',
  16: '产品态度分布',
};

const TEMPLATE_ONLY_TYPES: Record<number, string> = {
  4: '产品声量份额',
  12: '类型 12',
  13: '类型 13',
  14: '类型 14',
  15: '类型 15',
  17: '类型 17',
  18: '类型 18',
  19: '类型 19',
  20: '类型 20',
  21: '类型 21',
  22: '类型 22',
};

const DEFAULT_PLAN_TIME = '21:00:00';

interface SourceConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

interface OnboardPromptRow {
  id: string;
  text: string;
  version: number;
}

interface OnboardConcernDraft {
  name: string;
  type: number;
  metricConfig: Record<string, unknown>;
  competitorName: string | null;
  configuredProducts: Array<{ id: string; name: string; type: number; deleted: boolean }>;
}

export interface OnboardBuildResult {
  ok: boolean;
  database: string;
  templateProduct: string;
  mainProductId: string;
  mainProductName: string;
  promptRows: OnboardPromptRow[];
  concerns: OnboardConcernDraft[];
  skippedExisting: string[];
  skippedTemplateTypes: string[];
  missingProducts: string[];
  missingPrompts: string[];
  planName: string;
  planTimeBeijing: string;
  planNextRunAt: string;
  planExists: boolean;
  promptsToLink: string[];
}

interface PendingConfirm {
  request: GeoOnboardPreviewRequest;
  expiresAt: number;
}

function utcNowLiteral(now: Date): string {
  return now.toISOString().slice(0, 23).replace('T', ' ');
}

function shanghaiToday(now: Date): string {
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

function nextRunUtcLiteral(timeStr: string, now: Date): string {
  const [h, m] = timeStr.split(':').map(Number);
  const bjNowMs = now.getTime() + 8 * 3600_000;
  const bjDayStart = Math.floor(bjNowMs / 86_400_000) * 86_400_000;
  let slotMs = bjDayStart + (h * 3600 + m * 60) * 1000;
  if (slotMs <= bjNowMs + 15 * 60_000) slotMs += 86_400_000;
  return new Date(slotMs - 8 * 3600_000).toISOString().slice(0, 23).replace('T', ' ');
}

function addHoursToTime(timeStr: string, hours: number): string {
  const [h, m, s] = timeStr.split(':').map(Number);
  const total = (h + hours) % 24;
  const hh = String(total).padStart(2, '0');
  return `${hh}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** 幂等判重键：type 3/10 看竞品 id，type 11 看排序后的 productIds，其余只看 type */
function concernDedupKey(type: number, metricConfig: Record<string, unknown> | null): string {
  const config = metricConfig ?? {};
  if (type === 3 || type === 10) {
    return `${type}:${String(config.competitorProductId ?? '')}`;
  }
  if (type === 11) {
    const ids = Array.isArray(config.productIds) ? [...(config.productIds as unknown[])] : [];
    return `${type}:${ids.map(String).sort().join('|')}`;
  }
  return `${type}`;
}

async function queryRows<T extends RowDataPacket>(conn: mysql.Connection, sql: string, params: unknown[]): Promise<T[]> {
  const [rows] = await conn.query<T[]>(sql, params);
  return rows;
}

export async function buildOnboardPlan(
  conn: mysql.Connection,
  request: GeoOnboardPreviewRequest,
): Promise<OnboardBuildResult> {
  const now = new Date();
  const database = conn.config.database ?? '';

  const productNames = [request.templateProduct, request.mainProduct, ...request.competitors];
  const uniqueNames = [...new Set(productNames.filter((n: string) => n.length > 0))];
  const placeholders = uniqueNames.map(() => '?').join(',');
  const productRows = await queryRows<RowDataPacket & { id: string; name: string }>(
    conn,
    `SELECT id, name FROM products WHERE del_flg IS NULL AND name IN (${placeholders})`,
    uniqueNames,
  );
  const productByName = new Map(productRows.map((row) => [row.name, row]));
  const missingProducts = uniqueNames.filter((name) => !productByName.has(name));

  const mainProduct = productByName.get(request.mainProduct);
  const templateProduct = productByName.get(request.templateProduct);

  const promptIdPlaceholders = request.promptIds.map(() => '?').join(',');
  const promptRowsRaw = await queryRows<RowDataPacket & { id: string; text: string; version: number; status: number }>(
    conn,
    `SELECT id, text, version, status FROM prompts WHERE id IN (${promptIdPlaceholders})`,
    request.promptIds,
  );
  const promptById = new Map(promptRowsRaw.map((row) => [row.id, row]));
  const missingPrompts: string[] = [];
  for (const id of request.promptIds) {
    const row = promptById.get(id);
    if (!row || row.status === 2) missingPrompts.push(id);
  }
  const promptRows: OnboardPromptRow[] = request.promptIds
    .filter((id) => promptById.has(id) && promptById.get(id)!.status !== 2)
    .map((id) => {
      const row = promptById.get(id)!;
      return { id: row.id, text: row.text, version: Number(row.version) };
    });

  const competitorDrafts = [...new Set(request.competitors)]
    .filter((name) => name !== request.mainProduct && productByName.has(name))
    .map((name) => {
      const row = productByName.get(name)!;
      return { id: row.id, name: row.name };
    });

  const concerns: OnboardConcernDraft[] = [];
  const skippedTemplateTypes: string[] = [];

  if (templateProduct && mainProduct) {
    const templateRows = await queryRows<RowDataPacket & { type: number; metric_config: string | null }>(
      conn,
      `SELECT DISTINCT type, metric_config FROM concerns WHERE product_id = ? AND del_flg IS NULL`,
      [templateProduct.id],
    );
    const templateTypes = [...new Set(templateRows.map((row) => Number(row.type)))].sort((a, b) => a - b);
    for (const type of templateTypes) {
      if (SIMPLE_TYPE_SUFFIX[type]) {
        concerns.push({
          name: `${request.mainProduct}${SIMPLE_TYPE_SUFFIX[type]}`,
          type,
          metricConfig: {},
          competitorName: null,
          configuredProducts: [],
        });
      } else if (type === 3) {
        for (const competitor of competitorDrafts) {
          concerns.push({
            name: `${request.mainProduct}竞品提及率差（对比${competitor.name}）`,
            type,
            metricConfig: { competitorProductId: competitor.id },
            competitorName: competitor.name,
            configuredProducts: [{ id: competitor.id, name: competitor.name, type: 1, deleted: false }],
          });
        }
      } else if (type === 10) {
        for (const competitor of competitorDrafts) {
          concerns.push({
            name: `${request.mainProduct}推荐对比胜率（对比${competitor.name}）`,
            type,
            metricConfig: { tiePolicy: 'include', competitorProductId: competitor.id },
            competitorName: competitor.name,
            configuredProducts: [{ id: competitor.id, name: competitor.name, type: 1, deleted: false }],
          });
        }
      } else if (type === 11) {
        const competitorIds = competitorDrafts.map((c) => c.id).sort();
        concerns.push({
          name: `${request.mainProduct}未覆盖机会清单`,
          type,
          metricConfig: { productIds: competitorIds },
          competitorName: null,
          configuredProducts: competitorDrafts.map((c) => ({ id: c.id, name: c.name, type: 1, deleted: false })),
        });
      } else if (TEMPLATE_ONLY_TYPES[type]) {
        skippedTemplateTypes.push(TEMPLATE_ONLY_TYPES[type]);
      }
    }
  }

  const skippedExisting: string[] = [];
  let toCreate = concerns;
  if (mainProduct) {
    const existingRows = await queryRows<RowDataPacket & { type: number; metric_config: string | null }>(
      conn,
      `SELECT type, metric_config FROM concerns WHERE product_id = ? AND del_flg IS NULL`,
      [mainProduct.id],
    );
    const existingKeys = new Set<string>();
    for (const row of existingRows) {
      const raw: unknown = row.metric_config;
      let parsed: Record<string, unknown> | null = null;
      if (raw !== null && raw !== undefined && raw !== '') {
        parsed =
          typeof raw === 'string'
            ? (() => {
                try {
                  return JSON.parse(raw) as Record<string, unknown>;
                } catch {
                  return null;
                }
              })()
            : (raw as Record<string, unknown>);
      }
      existingKeys.add(concernDedupKey(Number(row.type), parsed));
    }
    toCreate = concerns.filter((draft) => {
      if (existingKeys.has(concernDedupKey(draft.type, draft.metricConfig))) {
        skippedExisting.push(draft.name);
        return false;
      }
      return true;
    });
  }

  const planRows = await queryRows<RowDataPacket & { name: string; time: string }>(
    conn,
    `SELECT name, time FROM plans WHERE del_flg IS NULL`,
    [],
  );
  const planExists = planRows.some((row) => row.name === request.planName);
  let planTimeBeijing: string;
  let promptsToLink: string[] = [];
  if (planExists) {
    const existingPlan = await queryRows<RowDataPacket & { id: string; time: string }>(
      conn,
      `SELECT id, time FROM plans WHERE del_flg IS NULL AND name = ?`,
      [request.planName],
    );
    planTimeBeijing = String(existingPlan[0].time);
    const linkedRows = await queryRows<RowDataPacket & { prompt_id: string }>(
      conn,
      `SELECT prompt_id FROM plan_prompts WHERE plan_id = ?`,
      [existingPlan[0].id],
    );
    const linked = new Set(linkedRows.map((row) => row.prompt_id));
    promptsToLink = promptRows.filter((p) => !linked.has(p.id)).map((p) => p.id);
  } else {
    const activeTimes = new Set(planRows.map((row) => String(row.time).slice(0, 8)));
    const latestTime = planRows.reduce<string>((max, row) => {
      const time = String(row.time).slice(0, 8);
      return time > max ? time : max;
    }, '');
    let candidate = latestTime ? addHoursToTime(latestTime, 3) : DEFAULT_PLAN_TIME;
    let guard = 0;
    while (activeTimes.has(candidate) && guard < 24) {
      candidate = addHoursToTime(candidate, 1);
      guard += 1;
    }
    planTimeBeijing = candidate;
    promptsToLink = promptRows.map((p) => p.id);
  }

  return {
    ok: missingProducts.length === 0 && missingPrompts.length === 0 && Boolean(mainProduct),
    database,
    templateProduct: request.templateProduct,
    mainProductId: mainProduct?.id ?? '',
    mainProductName: request.mainProduct,
    promptRows,
    concerns: toCreate,
    skippedExisting,
    skippedTemplateTypes,
    missingProducts,
    missingPrompts,
    planName: request.planName,
    planTimeBeijing,
    planNextRunAt: nextRunUtcLiteral(planTimeBeijing, now),
    planExists,
    promptsToLink,
  };
}

export interface OnboardWriteResult {
  concerns: number;
  concernVersions: number;
  concernLogs: number;
  concernPrompts: number;
  plans: number;
  planPrompts: number;
}

export async function writeOnboardPlan(
  conn: mysql.Connection,
  build: OnboardBuildResult,
): Promise<OnboardWriteResult> {
  const now = new Date();
  const utcNow = utcNowLiteral(now);
  const effectiveDate = shanghaiToday(now);
  const promptRows = build.promptRows;
  const result: OnboardWriteResult = {
    concerns: 0,
    concernVersions: 0,
    concernLogs: 0,
    concernPrompts: 0,
    plans: 0,
    planPrompts: 0,
  };

  const createdConcernIds: string[] = [];
  for (const draft of build.concerns) {
    const concernId = randomUUID();
    createdConcernIds.push(concernId);
    await conn.query(
      `INSERT INTO concerns (id,name,journey,tags,brand_led,standard_text,source_url,
        effective_date,status,version,created_at,updated_at,del_flg,type,product_id,metric_config)
       VALUES (?,?,NULL,'[]',0,'','',?,0,1,?,?,NULL,?,?,?)`,
      [
        concernId,
        draft.name,
        effectiveDate,
        utcNow,
        utcNow,
        draft.type,
        build.mainProductId,
        JSON.stringify(draft.metricConfig),
      ],
    );
    const snapshot = {
      name: draft.name,
      type: draft.type,
      prompts: promptRows.map((p) => ({ id: p.id, text: p.text, version: p.version })),
      productId: build.mainProductId,
      sourceUrl: '',
      productName: build.mainProductName,
      metricConfig: draft.metricConfig,
      standardText: '',
      effectiveDate,
      configuredProducts: draft.configuredProducts,
    };
    await conn.query(
      `INSERT INTO concern_versions (concern_id,version,snapshot,created_at) VALUES (?,1,?,?)`,
      [concernId, JSON.stringify(snapshot), utcNow],
    );
    await conn.query(`INSERT INTO concern_logs (id,concern_id,action,data,created_at) VALUES (?,?,0,?,?)`, [
      randomUUID(),
      concernId,
      '{"version": 1}',
      utcNow,
    ]);
    for (const prompt of promptRows) {
      await conn.query(`INSERT INTO concern_prompts (concern_id,prompt_id) VALUES (?,?)`, [concernId, prompt.id]);
    }
    result.concerns += 1;
    result.concernVersions += 1;
    result.concernLogs += 1;
    result.concernPrompts += promptRows.length;
  }

  let planId = '';
  if (!build.planExists) {
    planId = randomUUID();
    await conn.query(
      `INSERT INTO plans (id,name,time,platforms,status,created_at,updated_at,del_flg,next_run_at,schedule)
       VALUES (?,?,?,'["doubao","yuanbao","deepseek","qwen"]',0,?,?,NULL,?,'{"frequency": "daily"}')`,
      [planId, build.planName, build.planTimeBeijing, utcNow, utcNow, build.planNextRunAt],
    );
    result.plans = 1;
  } else {
    const existingPlan = await queryRows<RowDataPacket & { id: string }>(
      conn,
      `SELECT id FROM plans WHERE del_flg IS NULL AND name = ?`,
      [build.planName],
    );
    if (existingPlan.length === 0) {
      throw new Error(`计划 ${build.planName} 在写入时不存在，请重新预览`);
    }
    planId = existingPlan[0].id;
  }
  for (const promptId of build.promptsToLink) {
    await conn.query(`INSERT INTO plan_prompts (plan_id,prompt_id) VALUES (?,?)`, [planId, promptId]);
    result.planPrompts += 1;
  }

  if (createdConcernIds.length > 0) {
    const idPlaceholders = createdConcernIds.map(() => '?').join(',');
    const [versionCount] = await queryRows<RowDataPacket & { n: number }>(
      conn,
      `SELECT COUNT(*) AS n FROM concern_versions WHERE concern_id IN (${idPlaceholders})`,
      createdConcernIds,
    );
    if (Number(versionCount.n) !== result.concernVersions) {
      throw new Error('自查失败：concern_versions 计数不一致');
    }
    const [logCount] = await queryRows<RowDataPacket & { n: number }>(
      conn,
      `SELECT COUNT(*) AS n FROM concern_logs WHERE concern_id IN (${idPlaceholders})`,
      createdConcernIds,
    );
    if (Number(logCount.n) !== result.concernLogs) {
      throw new Error('自查失败：concern_logs 计数不一致');
    }
    const [cpCount] = await queryRows<RowDataPacket & { n: number }>(
      conn,
      `SELECT COUNT(*) AS n FROM concern_prompts WHERE concern_id IN (${idPlaceholders})`,
      createdConcernIds,
    );
    if (Number(cpCount.n) !== result.concernPrompts) {
      throw new Error('自查失败：concern_prompts 计数不一致');
    }
  }
  if (result.planPrompts > 0) {
    const [ppCount] = await queryRows<RowDataPacket & { n: number }>(
      conn,
      `SELECT COUNT(*) AS n FROM plan_prompts WHERE plan_id = ?`,
      [planId],
    );
    if (Number(ppCount.n) < result.planPrompts) {
      throw new Error('自查失败：plan_prompts 计数不一致');
    }
  }

  return result;
}

const RECOGNIZE_INSTANCE_ID = 'geo_product_onboard_recognize_1';
const RECOGNIZE_ACTION_KEY = 'textToJson';
const RECOGNIZE_SOURCE_PROMPT_LIMIT = 500;

/** AI 识别返回的原始结构（仅收敛字段类型，取值合法性由校验器把关） */
interface RecognizeRawOutput {
  mainProduct?: unknown;
  mainProductBrand?: unknown;
  planName?: unknown;
  competitors?: unknown;
  competitorUnmatched?: unknown;
  promptIds?: unknown;
  questionUnmatched?: unknown;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

@Injectable()
export class ProductOnboardService {
  private readonly logger = new Logger(ProductOnboardService.name);
  private readonly pendingConfirms = new Map<string, PendingConfirm>();

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject(CapabilityService) private readonly capabilityService: CapabilityService,
  ) {}

  private async loadSourceConfig(): Promise<SourceConfig> {
    const rowsAll = await this.db.select().from(geoDevSettings);
    const map = new Map(rowsAll.map((row: { key: string; value: string }) => [row.key, row.value]));
    if (!map.has('db_host')) {
      throw new BadRequestException('源库连接未配置，请先在「数据迁移」分区保存数据库连接');
    }
    return {
      host: map.get('db_host') ?? '',
      port: Number(map.get('db_port') ?? 3306),
      user: map.get('db_user') ?? '',
      password: process.env.GEO_MYSQL_PASSWORD ?? '',
      database: map.get('db_name') ?? '',
    };
  }

  private async connectSource(): Promise<mysql.Connection> {
    const config = await this.loadSourceConfig();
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

  async getOptions(promptLimit: number): Promise<GeoOnboardOptions> {
    const conn = await this.connectSource();
    try {
      const productRows = await queryRows<RowDataPacket & { id: string; name: string; status: number }>(
        conn,
        `SELECT id, name, status FROM products WHERE del_flg IS NULL ORDER BY name`,
        [],
      );
      const promptRows = await queryRows<RowDataPacket & { id: string; text: string; status: number; version: number }>(
        conn,
        `SELECT id, text, status, version FROM prompts ORDER BY created_at LIMIT ?`,
        [promptLimit],
      );
      const products: GeoOnboardProductOption[] = productRows.map((row) => ({
        id: row.id,
        name: row.name,
        status: Number(row.status),
      }));
      const prompts: GeoOnboardPromptOption[] = promptRows.map((row) => ({
        id: row.id,
        text: row.text,
        status: Number(row.status),
        version: Number(row.version),
      }));
      return { products, prompts };
    } finally {
      await conn.end();
    }
  }

  async recognize(request: GeoOnboardRecognizeRequest): Promise<GeoOnboardRecognizeResult> {
    const options = await this.getOptions(RECOGNIZE_SOURCE_PROMPT_LIMIT);
    const sourceProducts = options.products.map((product: GeoOnboardProductOption) => product.name);
    const activePrompts = options.prompts.filter((prompt: GeoOnboardPromptOption) => prompt.status !== 2);

    const sourceProductList = sourceProducts.join('\n');
    const sourceQuestionList = activePrompts
      .map((prompt: GeoOnboardPromptOption) => `${prompt.id} | ${prompt.text}`)
      .join('\n');
    const userProductRows = request.productRows
      .map(
        (row) =>
          `产品名称=${row.productName ?? ''}；品牌名称=${row.brandName ?? ''}；` +
          `公司类型=${row.companyType ?? ''}；公司名称=${row.company ?? ''}；产品别名=${row.productAliases ?? ''}`,
      )
      .join('\n');
    const userQuestionList = request.questions.join('\n');

    this.logger.log(
      `recognize onboard: rows=${request.productRows.length}, questions=${request.questions.length}, ` +
        `sourceProducts=${sourceProducts.length}, sourcePrompts=${activePrompts.length}`,
    );

    let raw: unknown;
    try {
      raw = await this.capabilityService
        .load(RECOGNIZE_INSTANCE_ID)
        .call(RECOGNIZE_ACTION_KEY, {
          source_product_list: sourceProductList,
          source_question_list: sourceQuestionList,
          user_product_rows: userProductRows,
          user_question_list: userQuestionList,
        });
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      this.logger.error(
        `AI capability call failed: instance=${RECOGNIZE_INSTANCE_ID}, error=${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException('AI 识别失败:' + message);
    }
    const output = (raw ?? {}) as RecognizeRawOutput;

    const droppedInvalid: string[] = [];
    const sourceProductSet = new Set(sourceProducts);
    const sourcePromptIds = new Set(activePrompts.map((prompt: GeoOnboardPromptOption) => prompt.id));

    let mainProduct = asString(output.mainProduct);
    if (mainProduct && !sourceProductSet.has(mainProduct)) {
      droppedInvalid.push(`主产品「${mainProduct}」不在源库产品清单中`);
      mainProduct = '';
    }
    const competitors: string[] = [];
    for (const name of asStringArray(output.competitors)) {
      if (sourceProductSet.has(name) && name !== mainProduct && !competitors.includes(name)) {
        competitors.push(name);
      } else if (!sourceProductSet.has(name)) {
        droppedInvalid.push(`竞品「${name}」不在源库产品清单中`);
      }
    }
    const promptIds: string[] = [];
    for (const id of asStringArray(output.promptIds)) {
      if (sourcePromptIds.has(id) && !promptIds.includes(id)) {
        promptIds.push(id);
      } else if (!sourcePromptIds.has(id)) {
        droppedInvalid.push(`问题 id「${id}」不在源库问题清单中`);
      }
    }
    const planName = asString(output.planName);
    const mainProductBrand = asString(output.mainProductBrand);
    const competitorUnmatched = asStringArray(output.competitorUnmatched);
    const questionUnmatched = asStringArray(output.questionUnmatched);

    if (droppedInvalid.length > 0) {
      this.logger.warn(`recognize dropped invalid items: ${droppedInvalid.join('；')}`);
    }
    if (!mainProduct && competitors.length === 0 && promptIds.length === 0) {
      throw new BadRequestException('AI 识别未能匹配到任何主产品、竞品或问题，请检查上传文件内容');
    }

    const message =
      `识别完成：主产品「${mainProduct}」` +
      `, 竞品 ${competitors.length} 个，问题 ${promptIds.length} 个` +
      (competitorUnmatched.length > 0 ? `；${competitorUnmatched.length} 个竞品未在源库找到` : '') +
      (questionUnmatched.length > 0 ? `；${questionUnmatched.length} 个问题未在源库找到` : '');
    return {
      ok: true,
      message,
      mainProduct,
      mainProductBrand,
      planName,
      competitors,
      competitorUnmatched,
      promptIds,
      questionUnmatched,
      droppedInvalid,
    };
  }

  async preview(request: GeoOnboardPreviewRequest): Promise<GeoOnboardPreviewResult> {
    const conn = await this.connectSource();
    try {
      const build = await buildOnboardPlan(conn, request);
      const sqlCount =
        build.concerns.length * (3 + build.promptRows.length) +
        (build.planExists ? 0 : 1) +
        build.promptsToLink.length;
      const concernsToCreate: GeoOnboardConcernPlanItem[] = build.concerns.map((draft) => ({
        name: draft.name,
        type: draft.type,
        metricConfig: JSON.stringify(draft.metricConfig),
        competitorName: draft.competitorName ?? undefined,
      }));
      let confirmToken = '';
      let message: string;
      if (!build.ok) {
        message = '核对未通过：产品或问题在源库中不存在（或已归档），请修正后重试';
      } else if (concernsToCreate.length === 0 && build.promptsToLink.length === 0) {
        confirmToken = '';
        message = '全部记录已存在，无需写入（幂等跳过）';
      } else {
        confirmToken = randomUUID();
        this.pendingConfirms.set(confirmToken, { request, expiresAt: Date.now() + CONFIRM_TTL_MS });
        message = '核对通过，请确认后执行写入';
      }
      return {
        ok: build.ok,
        message,
        database: build.database,
        templateProduct: build.templateProduct,
        planName: build.planName,
        planTimeBeijing: build.planTimeBeijing,
        planNextRunAt: build.planNextRunAt,
        planExists: build.planExists,
        planPromptsToLink: build.promptsToLink.length,
        concernsToCreate,
        skippedExisting: build.skippedExisting,
        skippedTemplateTypes: build.skippedTemplateTypes,
        missingProducts: build.missingProducts,
        missingPrompts: build.missingPrompts,
        promptCount: build.promptRows.length,
        sqlCount,
        confirmToken,
      };
    } finally {
      await conn.end();
    }
  }

  async execute(token: string): Promise<GeoOnboardExecuteResult> {
    if (process.env.GEO_MYSQL_ALLOW_WRITES !== 'true') throw new BadRequestException('源库写入默认关闭');
    const pending = this.pendingConfirms.get(token);
    if (!pending || pending.expiresAt < Date.now()) {
      this.pendingConfirms.delete(token);
      throw new BadRequestException('确认凭据不存在或已过期，请重新预览方案');
    }
    this.pendingConfirms.delete(token);
    const conn = await this.connectSource();
    try {
      const build = await buildOnboardPlan(conn, pending.request);
      if (!build.ok) {
        throw new BadRequestException('源库数据已变化，核对不再通过，请重新预览');
      }
      if (build.concerns.length === 0 && build.promptsToLink.length === 0) {
        return {
          ok: true,
          message: '全部记录已存在，本次未写入任何数据',
          concerns: 0,
          concernVersions: 0,
          concernLogs: 0,
          concernPrompts: 0,
          plans: 0,
          planPrompts: 0,
        };
      }
      await conn.beginTransaction();
      let counts: OnboardWriteResult;
      try {
        counts = await writeOnboardPlan(conn, build);
        await conn.commit();
      } catch (error) {
        await conn.rollback();
        throw error;
      }
      this.logger.log(
        `导入产品写入完成: ${build.mainProductName} concerns=${counts.concerns} concernPrompts=${counts.concernPrompts} plans=${counts.plans} planPrompts=${counts.planPrompts}`,
      );
      return {
        ok: true,
        message: '写入完成，所有记录已提交',
        ...counts,
      };
    } finally {
      await conn.end();
    }
  }
}
