import { Controller, Get, Query, Req } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import type { Request } from 'express';
import { ReportAccessService } from '@server/modules/report-access/report-access.service';
import { Transform, Type } from 'class-transformer';
import { METRIC_DIC_CODES, type MetricDictionaryResponse } from '@shared/api.interface';
import { MetricDictionaryService } from './metric-dictionary.service';

export class MetricDictionaryQueryDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, { message: 'month 需为 YYYY-MM 格式' })
  month?: string;

  @IsOptional()
  @IsIn(METRIC_DIC_CODES)
  metric_code?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'start 需为 YYYY-MM-DD 格式' })
  start?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'end 需为 YYYY-MM-DD 格式' })
  end?: string;
}

@Controller('api/metrics')
export class MetricDictionaryController {
  constructor(
    private readonly metricService: MetricDictionaryService,
    private readonly reportAccess: ReportAccessService,
  ) {}

  @Get()
  async getMetrics(
    @Req() req: Request,
    @Query() query: MetricDictionaryQueryDto,
  ): Promise<MetricDictionaryResponse> {
    const category = query.category ? query.category.trim() : '';
    if (category) {
      await this.reportAccess.assertCategoryAccess(req.userContext.userId, category);
    }
    return this.metricService.getMetrics({
      category: category || undefined,
      month: query.month || undefined,
      metricCode: query.metric_code || undefined,
      start: query.start || undefined,
      end: query.end || undefined,
    });
  }
}
