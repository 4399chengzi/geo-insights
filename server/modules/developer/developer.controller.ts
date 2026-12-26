import { Body, Controller, Get, Logger, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type {
  GeoBatchReanalyzeResponse,
  GeoOperationLogResponse,
} from '@shared/api.interface';
import { DeveloperService, type MigrationStage } from './developer.service';
import { DeveloperGuard } from './developer.guard';
import { OperationLogService } from '@server/modules/operation-log/operation-log.service';
import {
  SaveGeoDevAdvancedConfigDto,
  SaveGeoDevDbConfigDto,
} from './developer.dto';
import { BatchReanalyzeDto } from './batch-reanalyze.dto';
import { BatchReanalyzeService } from './batch-reanalyze.service';

@Controller('api/developer')
@NeedLogin()
@UseGuards(DeveloperGuard)
export class DeveloperController {
  private readonly logger = new Logger(DeveloperController.name);

  constructor(
    private readonly developerService: DeveloperService,
    private readonly operationLogService: OperationLogService,
    private readonly batchReanalyzeService: BatchReanalyzeService,
  ) {}

  @Get('access')
  getAccess(@Req() req): { allowed: boolean } {
    this.logger.log(`开发者控制台访问: ${req?.userContext?.userId ?? ''}`);
    return { allowed: true };
  }


  @Get('settings')
  async getSettings() {
    return this.developerService.getSettings();
  }

  @Put('settings/db')
  async saveDbConfig(@Body() dto: SaveGeoDevDbConfigDto) {
    return this.developerService.saveDbConfig(dto);
  }

  @Put('settings/advanced')
  async saveAdvanced(@Body() dto: SaveGeoDevAdvancedConfigDto) {
    return this.developerService.saveAdvanced({ autoRun: dto.autoRun, useCache: dto.useCache });
  }

  @Get('prompt')
  async getPrompt() {
    return this.developerService.getPrompt();
  }

  @Get('operation-logs')
  async getOperationLogs(
    @Query('limit') limit?: string,
  ): Promise<GeoOperationLogResponse> {
    const parsed = Number(limit);
    const safeLimit = Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), 200) : 100;
    return { items: await this.operationLogService.list(safeLimit) };
  }

  @Post('db/test')
  async testSourceConnection() {
    return this.developerService.testSourceConnection();
  }

  @Post('batch-reanalyze')
  async batchReanalyze(
    @Body() dto: BatchReanalyzeDto,
  ): Promise<GeoBatchReanalyzeResponse> {
    this.logger.log(`批量重新分析: ${dto.categories.join('\u3001')}`);
    return this.batchReanalyzeService.start(dto);
  }

  @Post('migration/incremental')
  async runIncrementalMigration(@Query('stage') stage?: string) {
    const stageArg: MigrationStage =
      stage === 'answers' || stage === 'dim' || stage === 'facts' || stage === 'runs'
        ? stage
        : 'all';
    return this.developerService.runIncrementalMigration('manual', stageArg);
  }

  @Get('migration/logs')
  async getMigrationLogs() {
    return this.developerService.getMigrationLogs();
  }
}
