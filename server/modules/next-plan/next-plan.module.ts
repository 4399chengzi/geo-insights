import { Module } from '@nestjs/common';
import { ReportAccessModule } from '@server/modules/report-access/report-access.module';
import { NextPlanController } from './next-plan.controller';
import { NextPlanService } from './next-plan.service';

@Module({
  imports: [ReportAccessModule],
  controllers: [NextPlanController],
  providers: [NextPlanService],
  exports: [NextPlanService],
})
export class NextPlanModule {}
