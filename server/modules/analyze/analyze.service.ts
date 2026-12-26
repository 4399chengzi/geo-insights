import { createHash } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, gt, lt, lte, ne, or, type SQL } from 'drizzle-orm';
import { geoAnalysisReports, geoReportHistory } from '@server/database/schema';
import type {
  GeoAnalysis,
  GeoAnalyzeIntroBackfillResponse,
  GeoAnalyzeReportResponse,
  GeoAnalyzeStartResponse,
  GeoAnalyzeStatusResponse,
  GeoFacts,
  GeoTaskStatus,
} from '@shared/api.interface';
import { GEO_FACTS_CALIBER_VERSION } from '@shared/api.interface';
import { FactsService } from './facts.service';
import { AiAnalysisService } from './ai-analysis.service';
import { NextPlanService } from '@server/modules/next-plan/next-plan.service';
import {
  validateAnalysis,
  validateSectionIntros,
} from './analysis-validator';

const MODEL_ID = 'miaoda-ai-text-to-json';
const STALE_LOCK_MS = 15 * 60 * 1000;

interface AnalyzeReportRow {
  reportVersion: number;
  month: string | null;
  taskStatus: string;
  taskError: string | null;
  facts: string;
  analysis: string;
  model: string | null;
  cacheVersion: string | null;
  generatedAt: Date | null;
  windowStart: string | null;
  windowEnd: string | null;
}

const toTaskStatus = (value: string | null | undefined): GeoTaskStatus => {
  if (value === 'running') return 'running';
  if (value === 'failed') return 'failed';
  return 'idle';
};

const toIso = (value: Date | null): string | null => {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
};

@Injectable()
export class AnalyzeService {
  private readonly logger = new Logger(AnalyzeService.name);

  /** 双保险并发锁：key = category::month */
  private readonly running = new Set<string>();

  /** 开篇补全并发锁：key = category::month */
  private readonly introRunning = new Set<string>();

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly factsService: FactsService,
    private readonly aiAnalysisService: AiAnalysisService,
    private readonly nextPlanService: NextPlanService,
  ) {}

  async startTask(
    category: string,
    month: string,
    force: boolean,
    manualHtml?: string,
    windowRange?: { start: string; end: string },
  ): Promise<GeoAnalyzeStartResponse> {
    if (windowRange && windowRange.start > windowRange.end) {
      throw new BadRequestException('分析范围开始日期不能晚于结束日期');
    }
    const rawWindow = windowRange ?? monthWindow(month);
    const resolved = await this.factsService.resolveActualWindow(
      category,
      rawWindow,
    );
    if (!resolved) {
      throw new BadRequestException('所选时间范围内没有监测数据，请调整分析范围');
    }
    const window = resolved;
    const storageMonth = window.end.slice(0, 7);
    if (!force) {
      const cached = await this.getRow(category, storageMonth, window);
      const cachedVersion = cached?.reportVersion ?? null;
      if (cached && cached.reportVersion > 0 && cached.taskStatus !== 'running') {
        return {
          taskStatus: 'idle',
          reportVersion: cached.reportVersion,
          message: '命中缓存',
          window,
        };
      }
      return {
        taskStatus: toTaskStatus(cached?.taskStatus),
        reportVersion: cachedVersion,
        message: '无缓存，请使用 force=true 生成',
        window,
      };
    }

    await this.db
      .insert(geoAnalysisReports)
      .values({
        category,
        month: storageMonth,
        windowStart: window.start,
        windowEnd: window.end,
      })
      .onConflictDoNothing({
        target: [
          geoAnalysisReports.category,
          geoAnalysisReports.windowStart,
          geoAnalysisReports.windowEnd,
        ],
      });

    // running 锁超过 15 分钟视为进程重启遗留的僵尸锁，允许新任务接管
    const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
    const locked = await this.db
      .update(geoAnalysisReports)
      .set({
        taskStatus: 'running',
        taskError: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(geoAnalysisReports.category, category),
          eq(geoAnalysisReports.windowStart, window.start),
          eq(geoAnalysisReports.windowEnd, window.end),
          or(
            ne(geoAnalysisReports.taskStatus, 'running'),
            lt(geoAnalysisReports.updatedAt, staleBefore),
          ),
        ),
      )
      .returning({ id: geoAnalysisReports.id });

    if (!locked.length) {
      const current = await this.getRow(category, storageMonth, window);
      return {
        taskStatus: 'running',
        reportVersion: current?.reportVersion ?? null,
        message: '任务进行中',
        window,
      };
    }

    if (manualHtml && manualHtml.trim() !== '') {
      await this.db.insert(geoReportHistory).values({
        category,
        month: storageMonth,
        reason: 'manual',
        html: manualHtml,
      });
    }

    void this.runTask(category, storageMonth, window).catch((error: unknown) => {
      this.logger.error(
        `background analyze task crashed: ${category} ${storageMonth}`,
        error instanceof Error ? error.stack : String(error),
      );
    });

    const started = await this.getRow(category, storageMonth, window);
    return {
      taskStatus: 'running',
      reportVersion: started?.reportVersion ?? null,
      message: '任务已启动，可在报告页查看进度',
      window,
    };
  }

  async getStatus(
    category: string,
    month?: string,
    window?: { start: string; end: string },
  ): Promise<GeoAnalyzeStatusResponse> {
    const row = await this.getRow(category, month, window);
    const ready =
      (row?.reportVersion ?? 0) > 0 && this.isCaliberFresh(row?.facts ?? null);
    return {
      taskStatus: toTaskStatus(row?.taskStatus),
      ready,
      reportVersion: row?.reportVersion ?? null,
      generatedAt: toIso(row?.generatedAt ?? null),
      error: row?.taskError ?? null,
    };
  }

  async getReport(
    category: string,
    month?: string,
    window?: { start: string; end: string },
  ): Promise<GeoAnalyzeReportResponse> {
    const row = await this.getRow(category, month, window, true);
    if (!row || row.reportVersion === 0) {
      throw new NotFoundException('暂无报告缓存，请先执行重新分析');
    }
    const facts = this.parseCached<GeoFacts>(row.facts, 'facts');
    if ((facts.caliberVersion ?? 0) < GEO_FACTS_CALIBER_VERSION) {
      throw new NotFoundException('报告统计口径已升级，请重新执行分析');
    }
    const analysis = this.parseCached<GeoAnalysis>(row.analysis, 'analysis');
    const reportWindow = facts.window?.start
      ? facts.window
      : { start: row.windowStart ?? '', end: row.windowEnd ?? '' };
    return {
      facts,
      analysis,
      meta: {
        category,
        month: row.month ?? month ?? '',
        window: reportWindow,
        generatedAt: toIso(row.generatedAt) ?? '',
        model: row.model ?? '',
        cacheVersion: row.cacheVersion ?? '',
        reportVersion: row.reportVersion,
      },
    };
  }

  /** 旧缓存补全：只生成 03/04 章节开篇两段文字，其余章节与人工修改原样保留 */
  async backfillIntros(
    category: string,
    month?: string,
    window?: { start: string; end: string },
  ): Promise<GeoAnalyzeIntroBackfillResponse> {
    const empty: GeoAnalyzeIntroBackfillResponse = {
      metricPanoramaIntro: null,
      geoDiagnosisIntro: null,
    };
    const key = `${category}::${window ? `${window.start}~${window.end}` : month ?? 'latest'}`;
    if (this.introRunning.has(key)) return empty;
    const row = await this.getRow(
      category,
      window ? undefined : month,
      window,
      true,
    );
    if (!row || row.reportVersion === 0) {
      throw new NotFoundException('暂无报告缓存，请先执行重新分析');
    }
    if (!this.isCaliberFresh(row.facts)) {
      throw new NotFoundException('报告统计口径已升级，请重新执行分析');
    }
    const facts = this.parseCached<GeoFacts>(row.facts, 'facts');
    const analysis = this.parseCached<GeoAnalysis>(row.analysis, 'analysis');
    if (
      (analysis.metricPanoramaIntro ?? '').trim() !== '' &&
      (analysis.geoDiagnosisIntro ?? []).length > 0
    ) {
      return {
        metricPanoramaIntro: analysis.metricPanoramaIntro ?? null,
        geoDiagnosisIntro: analysis.geoDiagnosisIntro ?? null,
      };
    }
    this.introRunning.add(key);
    try {
      const intros = await this.aiAnalysisService.generateIntros(facts);
      const error = validateSectionIntros(
        facts,
        intros.metricPanoramaIntro,
        intros.geoDiagnosisIntro,
      );
      if (error) {
        this.logger.warn(
          `intro backfill validation failed: ${category} ${month} - ${error}`,
        );
        return empty;
      }
      const merged: GeoAnalysis = {
        ...analysis,
        metricPanoramaIntro: intros.metricPanoramaIntro,
        geoDiagnosisIntro: intros.geoDiagnosisIntro,
      };
      const analysisText = JSON.stringify(merged);
      const cacheVersion = createHash('sha256')
        .update(row.facts + analysisText)
        .digest('hex')
        .slice(0, 12);
      const introConditions: SQL[] = [eq(geoAnalysisReports.category, category)];
      if (window) {
        introConditions.push(eq(geoAnalysisReports.windowStart, window.start));
        introConditions.push(eq(geoAnalysisReports.windowEnd, window.end));
      } else {
        introConditions.push(eq(geoAnalysisReports.month, month));
      }
      await this.db
        .update(geoAnalysisReports)
        .set({ analysis: analysisText, cacheVersion, updatedAt: new Date() })
        .where(and(...introConditions));
      this.logger.log(`intro backfill succeeded: ${category} ${month}`);
      return {
        metricPanoramaIntro: intros.metricPanoramaIntro,
        geoDiagnosisIntro: intros.geoDiagnosisIntro,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      this.logger.warn(
        `intro backfill failed: ${category} ${month} - ${message}`,
      );
      return empty;
    } finally {
      this.introRunning.delete(key);
    }
  }

  /** 旧口径缓存：facts 缺少新版 caliberVersion 时视为过期，需重新分析 */
  private isCaliberFresh(rawFacts: string | null): boolean {
    if (!rawFacts) return false;
    try {
      const facts = JSON.parse(rawFacts) as Partial<GeoFacts>;
      return (facts.caliberVersion ?? 0) >= GEO_FACTS_CALIBER_VERSION;
    } catch {
      return false;
    }
  }

  private parseCached<T>(raw: string, label: string): T {
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new BadRequestException(`报告缓存解析失败：${label}`);
    }
  }

  private async getRow(
    category: string,
    month?: string,
    window?: { start: string; end: string },
    requireReady = false,
  ): Promise<AnalyzeReportRow | undefined> {
    const conditions: SQL[] = [eq(geoAnalysisReports.category, category)];
    if (window) {
      conditions.push(eq(geoAnalysisReports.windowStart, window.start));
      conditions.push(eq(geoAnalysisReports.windowEnd, window.end));
    } else if (month) {
      conditions.push(eq(geoAnalysisReports.month, month));
    } else if (requireReady) {
      conditions.push(gt(geoAnalysisReports.reportVersion, 0));
    }
    const [row] = await this.db
      .select({
        reportVersion: geoAnalysisReports.reportVersion,
        taskStatus: geoAnalysisReports.taskStatus,
        taskError: geoAnalysisReports.taskError,
        facts: geoAnalysisReports.facts,
        analysis: geoAnalysisReports.analysis,
        model: geoAnalysisReports.model,
        cacheVersion: geoAnalysisReports.cacheVersion,
        generatedAt: geoAnalysisReports.generatedAt,
        windowStart: geoAnalysisReports.windowStart,
        windowEnd: geoAnalysisReports.windowEnd,
        month: geoAnalysisReports.month,
      })
      .from(geoAnalysisReports)
      .where(and(...conditions))
      .orderBy(
        desc(geoAnalysisReports.updatedAt),
        desc(geoAnalysisReports.generatedAt),
      )
      .limit(1);
    return row;
  }

  private async runTask(
    category: string,
    month: string,
    window: { start: string; end: string },
  ): Promise<void> {
    const key = `${category}::${window.start}::${window.end}`;
    const lockAt = new Date();
    this.running.add(key);
    try {
      const facts = await this.factsService.computeFacts(category, month, window);
      const quoteCandidates = await this.factsService.loadQuoteCandidates(
        category,
        facts.window,
      );
      const lastMonthPlan = await this.nextPlanService.getLastMonthPlan(
        category,
        month,
      );
      let analysis: GeoAnalysis | null = null;
      let lastFailure: unknown = null;
      let correction: string | null = null;
      for (let attempt = 1; attempt <= 2 && !analysis; attempt++) {
        try {
          const candidate = await this.aiAnalysisService.analyze(
            facts,
            quoteCandidates,
            lastMonthPlan,
            correction,
          );
          const validationError = validateAnalysis(
            facts,
            candidate,
            quoteCandidates,
          );
          if (!validationError) {
            analysis = candidate;
            break;
          }
          lastFailure = new BadRequestException(
            `AI 分析结果校验失败：${validationError}`,
          );
          correction = validationError;
          this.logger.warn(
            `analysis validation failed (attempt ${attempt}): ${category} ${month} - ${validationError}`,
          );
        } catch (error) {
          lastFailure = error;
          this.logger.warn(
            `analysis plugin call failed (attempt ${attempt}): ${category} ${month} - ${
              error instanceof Error ? error.message : '未知错误'
            }`,
          );
        }
      }
      if (!analysis) {
        throw lastFailure;
      }
      await this.persistReport(category, month, facts, analysis, lockAt, window);
      this.logger.log(
        `analyze succeeded: ${category} ${month}, window ${facts.window.start}~${facts.window.end}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      this.logger.error(
        `analyze failed: ${category} ${month}`,
        error instanceof Error ? error.stack : String(error),
      );
      try {
        const released = await this.db
          .update(geoAnalysisReports)
          .set({
            taskStatus: 'failed',
            taskError: message.slice(0, 500),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(geoAnalysisReports.category, category),
              eq(geoAnalysisReports.windowStart, window.start),
              eq(geoAnalysisReports.windowEnd, window.end),
              lte(geoAnalysisReports.updatedAt, lockAt),
            ),
          )
          .returning({ id: geoAnalysisReports.id });
        if (!released.length) {
          this.logger.warn(
            `analyze lock taken over, skip failure state: ${category} ${month}`,
          );
        }
      } catch (updateError) {
        this.logger.error(
          `failed to persist analyze error state: ${category} ${month}`,
          updateError instanceof Error ? updateError.stack : String(updateError),
        );
      }
    } finally {
      this.running.delete(key);
    }
  }

  private async persistReport(
    category: string,
    month: string,
    facts: GeoFacts,
    analysis: GeoAnalysis,
    lockAt: Date,
    window: { start: string; end: string },
  ): Promise<void> {
    const factsText = JSON.stringify(facts);
    const analysisText = JSON.stringify(analysis);
    const cacheVersion = createHash('sha256')
      .update(factsText + analysisText)
      .digest('hex')
      .slice(0, 12);

    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          facts: geoAnalysisReports.facts,
          analysis: geoAnalysisReports.analysis,
          model: geoAnalysisReports.model,
          reportVersion: geoAnalysisReports.reportVersion,
          generatedAt: geoAnalysisReports.generatedAt,
        })
        .from(geoAnalysisReports)
        .where(
          and(
            eq(geoAnalysisReports.category, category),
            eq(geoAnalysisReports.windowStart, window.start),
            eq(geoAnalysisReports.windowEnd, window.end),
          ),
        )
        .limit(1);

      const hasPrevious =
        !!existing &&
        (existing.reportVersion > 0 || existing.facts !== '{}');
      if (hasPrevious) {
        await tx.insert(geoReportHistory).values({
          category,
          month,
          reason: 'auto',
          facts: existing.facts,
          analysis: existing.analysis,
          model: existing.model ?? null,
          reportVersion: existing.reportVersion,
          generatedAt: existing.generatedAt ?? null,
        });
      }

      const nextVersion = (existing?.reportVersion ?? 0) + 1;
      const now = new Date();
      await tx
        .update(geoAnalysisReports)
        .set({
          facts: factsText,
          analysis: analysisText,
          model: MODEL_ID,
          reportVersion: nextVersion,
          cacheVersion,
          generatedAt: now,
          taskStatus: 'idle',
        taskError: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(geoAnalysisReports.category, category),
          eq(geoAnalysisReports.windowStart, window.start),
          eq(geoAnalysisReports.windowEnd, window.end),
          lte(geoAnalysisReports.updatedAt, lockAt),
        ),
      );
    });
  }
}

/** 未传分析范围时按 month 整月兜底 */
function monthWindow(month: string): { start: string; end: string } {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const end = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  return { start: `${month}-01`, end };
}
