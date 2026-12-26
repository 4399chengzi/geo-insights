import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type {
  GeoOnboardExecuteResult,
  GeoOnboardOptions,
  GeoOnboardPreviewResult,
  GeoOnboardRecognizeRequest,
  GeoOnboardRecognizeResult,
} from '@shared/api.interface';
import { DeveloperGuard } from './developer.guard';
import { ProductOnboardService } from './product-onboard.service';
import {
  GeoOnboardExecuteDto,
  GeoOnboardOptionsQueryDto,
  GeoOnboardPreviewDto,
  GeoOnboardRecognizeDto,
} from './product-onboard.dto';

@Controller('api/developer/product-onboard')
@NeedLogin()
@UseGuards(DeveloperGuard)
export class ProductOnboardController {
  constructor(private readonly productOnboardService: ProductOnboardService) {}

  @Get('options')
  async getOptions(@Query() query: GeoOnboardOptionsQueryDto): Promise<GeoOnboardOptions> {
    return this.productOnboardService.getOptions(query.promptLimit ?? 500);
  }

  @Post('preview')
  async preview(@Body() dto: GeoOnboardPreviewDto): Promise<GeoOnboardPreviewResult> {
    return this.productOnboardService.preview(dto);
  }

  @Post('execute')
  async execute(@Body() dto: GeoOnboardExecuteDto): Promise<GeoOnboardExecuteResult> {
    return this.productOnboardService.execute(dto.token);
  }

  @Post('recognize')
  async recognize(@Body() dto: GeoOnboardRecognizeDto): Promise<GeoOnboardRecognizeResult> {
    return this.productOnboardService.recognize(dto satisfies GeoOnboardRecognizeRequest);
  }
}
