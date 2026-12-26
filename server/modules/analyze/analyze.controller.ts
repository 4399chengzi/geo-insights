import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { OperationLogService } from '@server/modules/operation-log/operation-log.service';
import type {
  GeoAnalyzeIntroBackfillResponse,
  GeoAnalyzeReportResponse,
  GeoAnalyzeStartResponse,
  GeoAnalyzeStatusResponse,
} from '@shared/api.interface';
import { AnalyzeService } from './analyze.service';
import {
  AnalyzeQueryDto,
  AnalyzeReportQueryDto,
  AnalyzeRequestDto,
  toWindow,
} from './analyze.dto';

@Controller('api/analyze')
@NeedLogin()
export class AnalyzeController {
  constructor(
    private readonly analyzeService: AnalyzeService,
    private readonly reportAccess: ReportAccessService,
    private readonly operationLog: OperationLogService,
  ) {}

  @Post()
  async start(@Req() req: Request, @Body() dto: AnalyzeRequestDto): Promise<GeoAnalyzeStartResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, dto.category);
    await this.reportAccess.assertCanEdit(req.userContext.userId, dto.category);
    const isManualEdit = Boolean(dto.manualHtml && dto.manualHtml.trim() !== '');
    const windowText = dto.startDate && dto.endDate
      ? `${dto.startDate} ~ ${dto.endDate}`
      : `整月 ${dto.month}`;
    const result = await this.analyzeService.startTask(
      dto.category,
      dto.month,
      dto.force,
      dto.manualHtml,
      dto.startDate && dto.endDate
        ? { start: dto.startDate, end: dto.endDate }
        : undefined,
    );
    void this.operationLog.record(
      req.userContext.userId,
      req.userContext.userName,
      isManualEdit ? 'edit_report' : 'reanalyze',
      dto.category,
      isManualEdit ? `保存编辑报告 ${windowText}` : `启动重新分析 ${windowText}`,
    );
    return result;
  }

  @Get('status')
  async getStatus(
    @Req() req: Request,
    @Query() query: AnalyzeQueryDto,
  ): Promise<GeoAnalyzeStatusResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.analyzeService.getStatus(
      query.category,
      query.month,
      toWindow(query.startDate, query.endDate),
    );
  }

  @Get('report')
  async getReport(
    @Req() req: Request,
    @Query() query: AnalyzeReportQueryDto,
  ): Promise<GeoAnalyzeReportResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.analyzeService.getReport(
      query.category,
      query.month,
      toWindow(query.startDate, query.endDate),
    );
  }

  /** 旧缓存报告补全 03/04 章节开篇分析：只生成两段文字，其余内容原样保留 */
  @Post('intros')
  async backfillIntros(
    @Req() req: Request,
    @Body() dto: AnalyzeQueryDto,
  ): Promise<GeoAnalyzeIntroBackfillResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, dto.category);
    await this.reportAccess.assertCanEdit(req.userContext.userId, dto.category);
    const result = await this.analyzeService.backfillIntros(
      dto.category,
      dto.month,
      toWindow(dto.startDate, dto.endDate),
    );
    void this.operationLog.record(
      req.userContext.userId,
      req.userContext.userName,
      'backfill_intros',
      dto.category,
      `补全章节开篇 ${dto.month}`,
    );
    return result;
  }
}
