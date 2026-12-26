import { Module } from '@nestjs/common';
import { CitationStatsController } from './citation-stats.controller';
import { CitationStatsService } from './citation-stats.service';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';

@Module({
  imports: [ReportAccessModule],
  controllers: [CitationStatsController],
  providers: [CitationStatsService],
  exports: [CitationStatsService],
})
export class CitationStatsModule {}
