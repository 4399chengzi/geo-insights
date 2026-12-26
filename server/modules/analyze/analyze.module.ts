import { OperationLogModule } from '@server/modules/operation-log/operation-log.module';
import { Module } from '@nestjs/common';
import { AnalyzeController } from './analyze.controller';
import { AnalyzeService } from './analyze.service';
import { FactsService } from './facts.service';
import { AiAnalysisService } from './ai-analysis.service';
import { CitationStatsModule } from '@server/modules/citation-stats/citation-stats.module';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';
import { NextPlanModule } from '@server/modules/next-plan/next-plan.module';

@Module({
  imports: [
    CitationStatsModule,
    ReportAccessModule,
    OperationLogModule,
    NextPlanModule,
  ],
  controllers: [AnalyzeController],
  providers: [AnalyzeService, FactsService, AiAnalysisService],
  exports: [AnalyzeService, FactsService],
})
export class AnalyzeModule {}
