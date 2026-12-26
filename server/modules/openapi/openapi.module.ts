import { Module } from '@nestjs/common';
import { DashboardModule } from '@server/modules/dashboard/dashboard.module';
import { GeoReportModule } from '@server/modules/geo-report/geo-report.module';
import { OpenApiCatalogController } from './catalog.openapi.controller';
import { OpenApiDashboardController } from './dashboard.openapi.controller';
import { OpenApiService } from './openapi.service';

@Module({
  imports: [DashboardModule, GeoReportModule],
  controllers: [OpenApiCatalogController, OpenApiDashboardController],
  providers: [OpenApiService],
})
export class OpenApiModule {}
