import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { DevAnalyticsOverview } from '@shared/api.interface';
import { AnalyticsOverviewService, ANALYTICS_MAX_DAYS } from './analytics-overview.service';
import { DeveloperGuard } from './developer.guard';

@Controller('api/developer')
@NeedLogin()
@UseGuards(DeveloperGuard)
export class AnalyticsOverviewController {
  constructor(private readonly analyticsOverviewService: AnalyticsOverviewService) {}

  @Get('analytics/overview')
  async getOverview(
    @Req() req: Request,
    @Query('days') days?: string,
  ): Promise<DevAnalyticsOverview> {
    const parsed = Number(days);
    const safeDays =
      Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), ANALYTICS_MAX_DAYS) : 30;
    return this.analyticsOverviewService.getOverview(safeDays, req.userContext?.appId ?? '');
  }
}
