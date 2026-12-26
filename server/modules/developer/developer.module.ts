import { OperationLogModule } from '@server/modules/operation-log/operation-log.module';
import { AnalyzeModule } from '@server/modules/analyze/analyze.module';
import { Module } from '@nestjs/common';
import { DeveloperController } from './developer.controller';
import { DeveloperGuard } from './developer.guard';
import { DeveloperService } from './developer.service';
import { DeveloperAutomationService } from './developer.automation';
import { ProductOnboardController } from './product-onboard.controller';
import { ProductOnboardService } from './product-onboard.service';
import { BatchReanalyzeService } from './batch-reanalyze.service';
import { AnalyticsOverviewController } from './analytics-overview.controller';
import { AnalyticsOverviewService } from './analytics-overview.service';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';
import { AppAnalyticsModule } from '@server/modules/app-analytics/app-analytics.module';

@Module({
  imports: [AnalyzeModule, ReportAccessModule, OperationLogModule, AppAnalyticsModule],
  controllers: [DeveloperController, ProductOnboardController, AnalyticsOverviewController],
  providers: [
    DeveloperService,
    DeveloperGuard,
    DeveloperAutomationService,
    ProductOnboardService,
    BatchReanalyzeService,
    AnalyticsOverviewService,
  ],
})
export class DeveloperModule {}
