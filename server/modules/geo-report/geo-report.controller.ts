import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { GeoReportAccessView } from '@shared/api.interface';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { OperationLogService } from '@server/modules/operation-log/operation-log.service';
import { GeoReportService } from './geo-report.service';
import { GeoWindowQueryDto, SaveGeoGeneratedReportDto } from './geo-report.dto';

@Controller('api/geo-report')
@NeedLogin()
export class GeoReportController {
  constructor(
    private readonly geoReportService: GeoReportService,
    private readonly reportAccess: ReportAccessService,
    private readonly operationLog: OperationLogService,
  ) {}

  @Get('status')
  async getStatus() {
    return this.geoReportService.getStatus();
  }

  @Get('products')
  async getProducts() {
    return this.geoReportService.getProducts();
  }

  @Get('access')
  async getAccess(@Req() req: Request): Promise<GeoReportAccessView> {
    return this.reportAccess.getAccessView(req.userContext.userId);
  }

  @Get('overview')
  async getOverview(@Req() req: Request, @Query() query: GeoWindowQueryDto) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.productName);
    return this.geoReportService.getOverview(query.productName, query.start, query.end);
  }

  @Get('trend')
  async getTrend(@Req() req: Request, @Query() query: GeoWindowQueryDto) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.productName);
    return this.geoReportService.getTrend(query.productName, query.start, query.end);
  }

  @Get('competitors')
  async getCompetitors(@Req() req: Request, @Query() query: GeoWindowQueryDto) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.productName);
    return this.geoReportService.getCompetitors(query.productName, query.start, query.end);
  }

  @Get('brief')
  async getBrief(@Req() req: Request, @Query() query: GeoWindowQueryDto) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.productName);
    return this.geoReportService.getBrief(query.productName, query.start, query.end);
  }

  @Get('generated/latest')
  async getLatestGenerated(@Req() req: Request, @Query('productName') productName: string) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, productName);
    return this.geoReportService.getLatestGenerated(productName);
  }

  @Post('generated')
  async saveGenerated(@Req() req: Request, @Body() dto: SaveGeoGeneratedReportDto) {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, dto.productName);
    await this.reportAccess.assertCanEdit(req.userContext.userId, dto.productName);
    const result = await this.geoReportService.saveGenerated(dto);
    void this.operationLog.record(
      req.userContext.userId,
      req.userContext.userName,
      'generate_report',
      dto.productName,
      `AI 报告落库 ${dto.windowStart} ~ ${dto.windowEnd}`,
    );
    return result;
  }
}
