import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type {
  DashboardAnswerDetail,
  DashboardCollectionResponse,
  DashboardGroupSummaryResponse,
  DashboardGroupTrendsResponse,
  DashboardHomeResponse,
  DashboardMetaResponse,
} from '@shared/api.interface';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { DashboardQueryDto, DashboardGroupQueryDto, DashboardAnswerQueryDto } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@Controller('api/dashboard')
@NeedLogin()
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly reportAccess: ReportAccessService,
  ) {}

  @Get('meta')
  async getMeta(@Req() req: Request): Promise<DashboardMetaResponse> {
    const access = await this.reportAccess.getAccessView(req.userContext.userId);
    return this.dashboardService.getMeta(access.categories);
  }

  @Get('home')
  async getHome(@Query() query: DashboardQueryDto): Promise<DashboardHomeResponse> {
    return this.dashboardService.getHome(query.start, query.end, query.platform);
  }

  @Get('group/summary')
  async getGroupSummary(
    @Req() req: Request,
    @Query() query: DashboardGroupQueryDto,
  ): Promise<DashboardGroupSummaryResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.dashboardService.getGroupSummary(
      query.category,
      query.start,
      query.end,
      query.platform,
      query.productId,
    );
  }

  @Get('group/trends')
  async getGroupTrends(
    @Req() req: Request,
    @Query() query: DashboardGroupQueryDto,
  ): Promise<DashboardGroupTrendsResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.dashboardService.getGroupTrends(
      query.category,
      query.start,
      query.end,
      query.platform,
    );
  }

  @Get('group/answer/:attemptId')
  async getGroupAnswer(
    @Req() req: Request,
    @Param('attemptId') attemptId: string,
    @Query() query: DashboardAnswerQueryDto,
  ): Promise<DashboardAnswerDetail> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.dashboardService.getAnswerDetail(query.category, attemptId);
  }

  @Get('group/collection')
  async getGroupCollection(
    @Req() req: Request,
    @Query() query: DashboardGroupQueryDto,
  ): Promise<DashboardCollectionResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category);
    return this.dashboardService.getGroupCollection(
      query.category,
      query.start,
      query.end,
      query.platform,
    );
  }
}
