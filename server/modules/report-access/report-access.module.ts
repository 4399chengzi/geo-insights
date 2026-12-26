import { Module } from '@nestjs/common';
import { ReportAccessService } from './report-access.service';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';
import { PermissionAdminGuard } from './permission-admin.guard';
import { PermissionRosterService } from './permission-roster.service';

@Module({
  controllers: [PermissionsController],
  providers: [
    ReportAccessService,
    PermissionsService,
    PermissionAdminGuard,
    PermissionRosterService,
  ],
  exports: [ReportAccessService, PermissionsService],
})
export class ReportAccessModule {}
