import { APP_FILTER } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';
import { AutomationModule } from '@lark-apaas/nestjs-trigger';

import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { GeoReportModule } from './modules/geo-report/geo-report.module';
import { DeveloperModule } from './modules/developer/developer.module';
import { AnalyzeModule } from './modules/analyze/analyze.module';
import { ReportAccessModule } from './modules/report-access/report-access.module';
import { OperationLogModule } from './modules/operation-log/operation-log.module';
import { MetricDictionaryModule } from './modules/metric-dictionary/metric-dictionary.module';
import { CitationStatsModule } from './modules/citation-stats/citation-stats.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { NextPlanModule } from './modules/next-plan/next-plan.module';
import { AppAnalyticsModule } from './modules/app-analytics/app-analytics.module';
import { OpenApiModule } from './modules/openapi/openapi.module';
import { ViewModule } from './modules/view/view.module';

@Module({
  imports: [
    // 平台 Module，提供平台能力
    PlatformModule.forRoot(),
    // 自动化任务 Module，提供定时/触发器能力
    AutomationModule.forRoot(),
    // ====== @route-section: business-modules START ======
    // Place all business modules here.Do NOT add fallback modules here.
    GeoReportModule,
    DeveloperModule,
    AnalyzeModule,
    ReportAccessModule,
    NextPlanModule,
    OperationLogModule,
    MetricDictionaryModule,
    CitationStatsModule,
    DashboardModule,
    AppAnalyticsModule,
    OpenApiModule,
    // ====== @route-section: business-modules END ======

    // ⚠️ @route-order: last
    // ViewModule is the fallback route module, must be registered last.
    ViewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
