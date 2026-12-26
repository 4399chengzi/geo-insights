import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ReportAccessService } from './report-access.service';

/** 权限管理员守卫：系统管理员或 permission_admins 名单，与业务授权物理分离 */
@Injectable()
export class PermissionAdminGuard implements CanActivate {
  private readonly logger = new Logger(PermissionAdminGuard.name);

  constructor(private readonly reportAccess: ReportAccessService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId: string = request?.userContext?.userId ?? '';
    if (!userId) {
      throw new ForbiddenException('无权限访问权限设置');
    }
    const allowed = await this.reportAccess.isPermissionAdmin(userId);
    if (!allowed) {
      this.logger.log(`非权限管理员访问被拒绝: ${userId}`);
      throw new ForbiddenException('无权限访问权限设置');
    }
    return true;
  }
}
