import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DeveloperService } from './developer.service';

@Injectable()
export class DeveloperGuard implements CanActivate {
  private readonly logger = new Logger(DeveloperGuard.name);

  constructor(private readonly developerService: DeveloperService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId: string = request?.userContext?.userId ?? '';
    if (!userId) {
      throw new ForbiddenException('仅开发者本人可访问开发者控制台');
    }
    const allowed = await this.developerService.isDeveloper(userId);
    if (!allowed) {
      this.logger.log(`非开发者访问被拒绝: ${userId}`);
      throw new ForbiddenException('仅开发者本人可访问开发者控制台');
    }
    return true;
  }
}
