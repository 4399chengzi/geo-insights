import { Module } from '@nestjs/common';
import { MetricDictionaryController } from './metric-dictionary.controller';
import { MetricDictionaryService } from './metric-dictionary.service';
import { CitationStatsModule } from '@server/modules/citation-stats/citation-stats.module';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';

@Module({
  imports: [CitationStatsModule, ReportAccessModule],
  controllers: [MetricDictionaryController],
  providers: [MetricDictionaryService],
})
export class MetricDictionaryModule {}
