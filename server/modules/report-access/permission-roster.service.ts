import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import * as lark from '@larksuiteoapi/node-sdk';
import { geoPermissionGrants } from '@server/database/schema';
import { ResponseCode } from '@server/common/constants/api_response_code';
import { BusinessException } from '@server/common/interfaces/exception.interface';
import {
  GEO_REPORT_CATEGORIES,
  type GeoPermissionRosterDoc,
  type GeoPermissionRosterDraft,
  type GeoPermissionRosterSaveResult,
} from '@shared/api.interface';

const ROSTER_DOC_URL = process.env.GEO_ROSTER_URL || '';
const ROSTER_DOCUMENT_ID = process.env.GEO_ROSTER_DOCUMENT_ID || '';
const FEISHU_APP_ID = '';
const FEISHU_APP_SECRET_ENV = 'LARK_APP_SECRET';
const FEISHU_APP_NAME = '授权应用';
const DOCX_CREATE_BATCH = 50;
const USER_LOOKUP_BATCH = 50;
/** 飞书应用级限制：单个应用每秒最多 3 次写接口调用 */
const DOCX_WRITE_INTERVAL_MS = 400;

const TEXT_FIELD_BY_BLOCK_TYPE: Record<number, string> = {
  2: 'text',
  3: 'heading1',
  4: 'heading2',
  5: 'heading3',
  6: 'heading4',
  7: 'heading5',
  8: 'heading6',
  9: 'heading7',
  10: 'heading8',
  11: 'heading9',
  12: 'bullet',
  13: 'ordered',
  14: 'code',
  15: 'quote',
  17: 'todo',
};

interface DocxTextRunElement {
  text_run: { content: string };
}

interface DocxTextBlockPayload {
  elements: DocxTextRunElement[];
}

interface DocxCreateBlock {
  block_type: number;
  text?: DocxTextBlockPayload;
  bullet?: DocxTextBlockPayload;
}

interface RosterLine {
  kind: 'paragraph' | 'bullet';
  content: string;
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function parseJsonBody(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function elementTextOf(element: unknown): string {
  const item = recordOf(element);
  if (!item) return '';
  const run = recordOf(item.text_run);
  return typeof run?.content === 'string' ? run.content : '';
}

function blockTextOf(block: Record<string, unknown>): string {
  const blockType = typeof block.block_type === 'number' ? block.block_type : 0;
  const field = TEXT_FIELD_BY_BLOCK_TYPE[blockType];
  if (!field) return '';
  const container = recordOf(block[field]);
  const elements: unknown[] = Array.isArray(container?.elements)
    ? container.elements
    : [];
  return elements.map((element: unknown) => elementTextOf(element)).join('');
}

/** 文档顶层块转编辑器文本：`- ` 开头是列表项，段落之间空行分隔 */
export function blocksToRosterText(blocks: unknown[]): string {
  const parts: string[] = [];
  let buffer: string[] = [];
  let kind: 'paragraph' | 'list' | null = null;
  const flush = (): void => {
    if (buffer.length) parts.push(buffer.join('\n'));
    buffer = [];
    kind = null;
  };
  for (const raw of blocks) {
    const block = recordOf(raw);
    if (!block) continue;
    const text = blockTextOf(block).trim();
    if (!text) continue;
    const blockType = typeof block.block_type === 'number' ? block.block_type : 0;
    const isList = blockType === 12 || blockType === 13;
    const nextKind: 'paragraph' | 'list' = isList ? 'list' : 'paragraph';
    if (kind !== null && kind !== nextKind) flush();
    kind = nextKind;
    buffer.push(isList ? `- ${text}` : text);
  }
  flush();
  return parts.join('\n\n');
}

/** 编辑器文本转待写入的块：`- ` / `• ` 开头的行是无序列表项，其余行是正文段落 */
export function parseRosterLines(content: string): RosterLine[] {
  const lines: RosterLine[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const bullet = /^[-•]\s+(.*)$/.exec(line);
    if (bullet) {
      const text = bullet[1].trim();
      if (text) lines.push({ kind: 'bullet', content: text });
      continue;
    }
    lines.push({ kind: 'paragraph', content: line });
  }
  return lines;
}

function toCreateBlock(line: RosterLine): DocxCreateBlock {
  const payload: DocxTextBlockPayload = {
    elements: [{ text_run: { content: line.content } }],
  };
  return line.kind === 'bullet'
    ? { block_type: 12, bullet: payload }
    : { block_type: 2, text: payload };
}

function resolveFeishuDomain(): lark.Domain | string {
  const environment = process.env.FORCE_FRAMEWORK_ENVIRONMENT
    ?.trim()
    .toLowerCase();
  return environment === 'boe' ? 'https://open.feishu-boe.cn' : lark.Domain.Feishu;
}

function createLarkHttpInstance(): lark.HttpInstance {
  const transport = lark.defaultHttpInstance.create({ timeout: 30_000 });
  const request: lark.HttpInstance['request'] = async (options) => {
    const response = await transport.request(options);
    return response.data;
  };
  return {
    request,
    get: (url, options) => request({ ...options, url, method: 'GET' }),
    delete: (url, options) => request({ ...options, url, method: 'DELETE' }),
    head: (url, options) => request({ ...options, url, method: 'HEAD' }),
    options: (url, options) => request({ ...options, url, method: 'OPTIONS' }),
    post: (url, data, options) =>
      request({ ...options, url, data, method: 'POST' }),
    put: (url, data, options) =>
      request({ ...options, url, data, method: 'PUT' }),
    patch: (url, data, options) =>
      request({ ...options, url, data, method: 'PATCH' }),
  };
}

let cachedClient:
  | {
      appId: string;
      secret: string;
      domain: lark.Domain | string;
      client: lark.Client;
    }
  | undefined;

function resolveFeishuAppId(): string {
  return process.env.LARK_APP_ID?.trim() || FEISHU_APP_ID;
}

function getFeishuClient(): lark.Client {
  const secret =
    process.env.LARK_APP_SECRET?.trim() ||
    process.env[FEISHU_APP_SECRET_ENV]?.trim();
  if (!secret || !resolveFeishuAppId() || !ROSTER_DOCUMENT_ID) {
    throw new BusinessException(
      ResponseCode.SERVICE_UNAVAILABLE,
      `尚未配置飞书应用凭证：请在妙搭「集成 → 飞书集成」中绑定飞书应用「${FEISHU_APP_NAME}」后重试。`,
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
  const appId = resolveFeishuAppId();
  const domain = resolveFeishuDomain();
  if (
    cachedClient &&
    cachedClient.appId === appId &&
    cachedClient.secret === secret &&
    cachedClient.domain === domain
  ) {
    return cachedClient.client;
  }
  const client = new lark.Client({
    appId,
    appSecret: secret,
    appType: lark.AppType.SelfBuild,
    domain,
    httpInstance: createLarkHttpInstance(),
    logger: { trace() {}, debug() {}, info() {}, warn() {}, error() {} },
  });
  cachedClient = { appId, secret, domain, client };
  return client;
}

@Injectable()
export class PermissionRosterService {
  private readonly logger = new Logger(PermissionRosterService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly authNPaasService: AuthNPaasService,
  ) {}

  /** 读取《GEO权限名单》文档当前正文 */
  async getDoc(): Promise<GeoPermissionRosterDoc> {
    const blocks = await this.fetchTopBlocks();
    const info = await this.invoke('docx.document.get', (client) =>
      client.docx.document.get({ path: { document_id: ROSTER_DOCUMENT_ID } }),
    );
    return {
      docUrl: ROSTER_DOC_URL,
      title: info.data?.document?.title ?? 'GEO权限名单',
      content: blocksToRosterText(blocks),
      revisionId: info.data?.document?.revision_id ?? null,
      fetchedAt: new Date().toISOString(),
    };
  }

  /** 整篇替换《GEO权限名单》文档正文：先追加新块，再删除原有块（失败不丢内容） */
  async saveDoc(rawContent: string): Promise<GeoPermissionRosterSaveResult> {
    const lines = parseRosterLines(rawContent);
    if (!lines.length) {
      throw new BusinessException(
        ResponseCode.BAD_REQUEST,
        '权限名单内容不能为空',
        HttpStatus.BAD_REQUEST,
      );
    }
    const existing = await this.fetchTopBlocks();
    const oldCount = existing.length;

    for (let start = 0; start < lines.length; start += DOCX_CREATE_BATCH) {
      const chunk = lines
        .slice(start, start + DOCX_CREATE_BATCH)
        .map(toCreateBlock);
      await this.invoke('docx.documentBlockChildren.create', (client) =>
        client.docx.documentBlockChildren.create({
          path: { document_id: ROSTER_DOCUMENT_ID, block_id: ROSTER_DOCUMENT_ID },
          data: { children: chunk },
        }),
      );
      await sleep(DOCX_WRITE_INTERVAL_MS);
    }

    if (oldCount > 0) {
      await this.invoke('docx.documentBlockChildren.batchDelete', (client) =>
        client.docx.documentBlockChildren.batchDelete({
          path: { document_id: ROSTER_DOCUMENT_ID, block_id: ROSTER_DOCUMENT_ID },
          data: { start_index: 0, end_index: oldCount },
        }),
      );
      await sleep(DOCX_WRITE_INTERVAL_MS);
    }

    const info = await this.invoke('docx.document.get', (client) =>
      client.docx.document.get({ path: { document_id: ROSTER_DOCUMENT_ID } }),
    );
    this.logger.log(
      `权限名单已写入《GEO权限名单》: blocks=${lines.length} replaced=${oldCount}`,
    );
    return {
      savedAt: new Date().toISOString(),
      blockCount: lines.length,
      revisionId: info.data?.document?.revision_id ?? null,
    };
  }

  /** 按当前授权表生成名单草稿（与文档同结构：一、全部看板权限；二、对应产品看板权限） */
  async generateDraft(appId: string): Promise<GeoPermissionRosterDraft> {
    const rows = await this.db
      .select({
        userId: geoPermissionGrants.userId,
        scope: geoPermissionGrants.scope,
        productId: geoPermissionGrants.productId,
      })
      .from(geoPermissionGrants);

    const allProductUsers = new Set<string>();
    const productUsers = new Map<string, Set<string>>();
    for (const row of rows) {
      if (row.scope === 'ALL_PRODUCTS') {
        allProductUsers.add(row.userId);
      } else if (row.scope === 'PRODUCT' && row.productId) {
        const users = productUsers.get(row.productId) ?? new Set<string>();
        users.add(row.userId);
        productUsers.set(row.productId, users);
      }
    }

    const allUserIds = new Set<string>(allProductUsers);
    for (const users of productUsers.values()) {
      for (const userId of users) allUserIds.add(userId);
    }
    const nameMap = await this.resolveUserNames([...allUserIds], appId);
    const nameOf = (userId: string): string => nameMap.get(userId) ?? userId;
    const sortedNames = (userIds: Iterable<string>): string[] =>
      [...userIds]
        .map(nameOf)
        .sort((a: string, b: string) => a.localeCompare(b, 'zh-Hans-CN'));

    const categoryOrder: string[] = [
      ...GEO_REPORT_CATEGORIES.filter((category: string) =>
        productUsers.has(category),
      ),
      ...[...productUsers.keys()]
        .filter(
          (category: string) =>
            !(GEO_REPORT_CATEGORIES as readonly string[]).includes(category),
        )
        .sort((a: string, b: string) => a.localeCompare(b, 'zh-Hans-CN')),
    ];

    const lines: string[] = ['一、全部看板权限', ''];
    const allNames = sortedNames(allProductUsers);
    lines.push(allNames.length ? `- ${allNames.join('、')}` : '- 暂无');
    lines.push('', '二、对应产品看板权限', '');

    const productLines = categoryOrder.map((category: string) => {
      const names = sortedNames(productUsers.get(category) ?? []);
      return `- ${category}：${names.join('、')}`;
    });
    if (productLines.length) lines.push(...productLines);
    else lines.push('- 暂无');

    return { content: lines.join('\n') };
  }

  private async resolveUserNames(
    userIds: string[],
    appId: string,
  ): Promise<Map<string, string>> {
    const nameMap = new Map<string, string>();
    if (!userIds.length) return nameMap;
    if (!appId) {
      this.logger.warn('请求上下文缺少 appId，权限名单无法解析人员姓名');
      return nameMap;
    }
    for (let start = 0; start < userIds.length; start += USER_LOOKUP_BATCH) {
      const chunk = userIds.slice(start, start + USER_LOOKUP_BATCH);
      try {
        const users = await this.authNPaasService.listUsersByIds(chunk);
        users.forEach((user, index: number) => {
          if (!user) return;
          const name = user.name?.zh_cn ?? user.name?.en_us ?? '';
          if (name) nameMap.set(chunk[index], name);
        });
      } catch (error: unknown) {
        this.logger.warn(`权限名单人员姓名解析失败，改用用户 ID: ${String(error)}`);
      }
    }
    return nameMap;
  }

  private async fetchTopBlocks(): Promise<unknown[]> {
    const blocks: unknown[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const currentToken = pageToken;
      const response = await this.invoke(
        'docx.documentBlockChildren.get',
        (client) =>
          client.docx.documentBlockChildren.get({
            path: {
              document_id: ROSTER_DOCUMENT_ID,
              block_id: ROSTER_DOCUMENT_ID,
            },
            params: { page_size: 500, page_token: currentToken },
          }),
      );
      const items: unknown[] = Array.isArray(response.data?.items)
        ? response.data.items
        : [];
      blocks.push(...items);
      if (!response.data?.has_more) break;
      pageToken = response.data?.page_token;
      if (!pageToken) break;
    }
    return blocks;
  }

  private async invoke<T extends { code?: number; msg?: string }>(
    operation: string,
    request: (client: lark.Client) => Promise<T>,
  ): Promise<T> {
    let result: T;
    try {
      result = await request(getFeishuClient());
    } catch (error: unknown) {
      if (error instanceof BusinessException) throw error;
      const response = recordOf(recordOf(error)?.response);
      const status =
        typeof response?.status === 'number' ? response.status : undefined;
      throw this.failure(operation, parseJsonBody(response?.data), status);
    }
    if (result?.code !== 0) {
      throw this.failure(operation, result, undefined);
    }
    return result;
  }

  private failure(
    operation: string,
    body: unknown,
    httpStatus?: number,
  ): BusinessException {
    const payload = recordOf(body);
    const rawCode = payload?.code;
    const code = typeof rawCode === 'number' ? rawCode : Number(rawCode);
    const nativeMessage =
      typeof payload?.msg === 'string' ? payload.msg.slice(0, 300) : '';
    this.logger.warn(
      `飞书文档调用失败 operation=${operation} ` +
        `code=${Number.isFinite(code) ? code : '-'} ` +
        `httpStatus=${httpStatus ?? '-'} msg=${nativeMessage || '-'}`,
    );

    if (code === 99991672) {
      const link = this.scopeLink(payload);
      return new BusinessException(
        ResponseCode.FORBIDDEN,
        `飞书应用「${FEISHU_APP_NAME}」缺少云文档读写权限：请在飞书开放平台为该应用开通 docx:document 权限并发布应用版本后重试。` +
          ` 申请权限：${link}`,
        HttpStatus.FORBIDDEN,
      );
    }
    if (code === 1770032 || httpStatus === 403) {
      return new BusinessException(
        ResponseCode.FORBIDDEN,
        `飞书应用「${FEISHU_APP_NAME}」还没有《GEO权限名单》文档的编辑权限：请文档拥有者或管理者在文档右上角「…」→「更多」→「添加文档应用」中添加该应用后重试。` +
          ` 打开文档：${ROSTER_DOC_URL}`,
        HttpStatus.FORBIDDEN,
      );
    }
    if (code === 1770002) {
      return new BusinessException(
        ResponseCode.NOT_FOUND,
        `未找到《GEO权限名单》文档，请确认文档未被删除或移动。 打开文档：${ROSTER_DOC_URL}`,
        HttpStatus.NOT_FOUND,
      );
    }
    if (code === 1770003) {
      return new BusinessException(
        ResponseCode.NOT_FOUND,
        '《GEO权限名单》文档已被删除，请重新创建文档后再试。',
        HttpStatus.NOT_FOUND,
      );
    }
    if (code === 99991400 || httpStatus === 429) {
      return new BusinessException(
        ResponseCode.TOO_MANY_REQUESTS,
        '飞书文档接口触发频率限制，请稍后重试。',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (code === 10014 || code === 99991671) {
      return new BusinessException(
        ResponseCode.SERVICE_UNAVAILABLE,
        `飞书应用「${FEISHU_APP_NAME}」凭证无效：请应用开发者核对飞书集成绑定状态后重试。`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    if (httpStatus === 400) {
      return new BusinessException(
        ResponseCode.BAD_REQUEST,
        `飞书拒绝本次文档操作${nativeMessage ? `：${nativeMessage}` : '，请稍后重试。'}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return new BusinessException(
      ResponseCode.BAD_GATEWAY,
      `飞书文档接口调用失败${nativeMessage ? `：${nativeMessage}` : '，请稍后重试。'}`,
      HttpStatus.BAD_GATEWAY,
    );
  }

  private scopeLink(payload: Record<string, unknown> | undefined): string {
    const error = recordOf(payload?.error);
    const violations = error?.permission_violations;
    const scopes: string[] = [];
    if (Array.isArray(violations)) {
      for (const item of violations) {
        const violation = recordOf(item);
        if (
          violation?.type === 'action_scope_required' &&
          typeof violation.subject === 'string' &&
          /^[a-zA-Z0-9_:.-]+$/.test(violation.subject)
        ) {
          scopes.push(violation.subject);
        }
      }
    }
    const selected = [...new Set(scopes)];
    const appId = resolveFeishuAppId();
    const query = encodeURIComponent(
      selected.length > 0 ? selected.join(',') : 'docx:document',
    );
    return `https://open.feishu.cn/app/${appId}/auth?q=${query}&op_from=openapi`;
  }
}
