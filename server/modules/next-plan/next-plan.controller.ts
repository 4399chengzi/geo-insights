import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { NextPlanService } from './next-plan.service';
import { SaveNextPlanDto } from './next-plan.dto';
import type { GeoNextPlan } from '@shared/api.interface';

@NeedLogin()
@Controller('api/next-plan')
export class NextPlanController {
  constructor(
    private readonly reportAccessService: ReportAccessService,
    private readonly nextPlanService: NextPlanService,
  ) {}

  @Get()
  async getPlan(
    @Req() req: Request,
    @Query('category') category: string,
  ): Promise<GeoNextPlan> {
    await this.reportAccessService.assertCategoryAccess(
      req.userContext.userId,
      category,
    );
    return this.nextPlanService.getCurrentPlan(category);
  }

  @Post()
  async savePlan(
    @Req() req: Request,
    @Body() dto: SaveNextPlanDto,
  ): Promise<GeoNextPlan> {
    const userId = req.userContext.userId;
    await this.reportAccessService.assertCanEdit(userId, dto.category);
    return this.nextPlanService.savePlan(userId, dto.category, dto.content);
  }
}
