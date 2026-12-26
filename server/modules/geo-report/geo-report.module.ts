import { OperationLogModule } from '@server/modules/operation-log/operation-log.module';
import { Module } from '@nestjs/common';
import { GeoReportController } from './geo-report.controller';
import { GeoReportService } from './geo-report.service';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';

@Module({
  imports: [ReportAccessModule, OperationLogModule],
  controllers: [GeoReportController],
  providers: [GeoReportService],
  exports: [GeoReportService],
})
export class GeoReportModule {}
