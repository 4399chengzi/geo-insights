import { Controller, Get, Query } from '@nestjs/common';
import {
  type DashboardGroupSummaryResponse,
  type DashboardGroupTrendsResponse,
  type DashboardHomeResponse,
  type DashboardMetaResponse,
} from '@shared/api.interface';
import {
  DashboardGroupQueryDto,
  DashboardQueryDto,
} from '@server/modules/dashboard/dashboard.dto';
import { OpenApiService } from './openapi.service';

@Controller('openapi/dashboard')
export class OpenApiDashboardController {
  constructor(private readonly openApiService: OpenApiService) {}

  @Get('meta')
  async getMeta(): Promise<DashboardMetaResponse> {
    return this.openApiService.getDashboardMeta();
  }

  @Get('home')
  async getHome(
    @Query() query: DashboardQueryDto,
  ): Promise<DashboardHomeResponse> {
    return this.openApiService.getDashboardHome(
      query.start,
      query.end,
      query.platform,
    );
  }

  @Get('group/summary')
  async getGroupSummary(
    @Query() query: DashboardGroupQueryDto,
  ): Promise<DashboardGroupSummaryResponse> {
    return this.openApiService.getDashboardGroupSummary(
      query.category,
      query.start,
      query.end,
      query.platform,
      query.productId,
    );
  }

  @Get('group/trends')
  async getGroupTrends(
    @Query() query: DashboardGroupQueryDto,
  ): Promise<DashboardGroupTrendsResponse> {
    return this.openApiService.getDashboardGroupTrends(
      query.category,
      query.start,
      query.end,
      query.platform,
    );
  }
}
