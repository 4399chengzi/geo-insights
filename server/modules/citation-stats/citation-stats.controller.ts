import { Controller, Get, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { GeoCitationStatsResponse } from '@shared/api.interface';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { CitationStatsService } from './citation-stats.service';
import { CitationStatsQueryDto } from './citation-stats.dto';

@Controller('api/citation-stats')
@NeedLogin()
export class CitationStatsController {
  constructor(
    private readonly citationStatsService: CitationStatsService,
    private readonly reportAccess: ReportAccessService,
  ) {}

  @Get()
  async getCitationStats(
    @Req() req: Request,
    @Query() query: CitationStatsQueryDto,
  ): Promise<GeoCitationStatsResponse> {
    await this.reportAccess.assertCategoryAccess(req.userContext.userId, query.category.trim());
    return this.citationStatsService.compute(
      query.category.trim(),
      query.start,
      query.end,
      query.platform,
    );
  }
}
