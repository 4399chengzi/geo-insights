import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import {
  type GeoPermissionChange,
  type GeoPermissionGrant,
  type GeoPermissionMigrateResult,
  type GeoPermissionMutationResult,
  type GeoPermissionRosterDoc,
  type GeoPermissionRosterDraft,
  type GeoPermissionRosterSaveResult,
  type GeoProductAccessRow,
  type GeoUserAccessItem,
} from '@shared/api.interface';
import { PermissionAdminGuard } from './permission-admin.guard';
import { PermissionRosterService } from './permission-roster.service';
import { PermissionsService } from './permissions.service';
import {
  BulkUpgradeDto,
  CopyPermissionsDto,
  GrantPermissionDto,
  ListChangesQueryDto,
  ListPermissionsQueryDto,
  RemoveUserDto,
  RevokePermissionDto,
  SavePermissionRosterDto,
} from './permissions.dto';

@Controller('api/permissions')
@NeedLogin()
@UseGuards(PermissionAdminGuard)
export class PermissionsController {
  constructor(
    private readonly permissions: PermissionsService,
    private readonly permissionRoster: PermissionRosterService,
  ) {}

  @Post('grant')
  async grant(
    @Req() req: Request,
    @Body() dto: GrantPermissionDto,
  ): Promise<GeoPermissionGrant> {
    return this.permissions.grant(req.userContext.userId, dto);
  }

  @Post('revoke')
  async revoke(
    @Req() req: Request,
    @Body() dto: RevokePermissionDto,
  ): Promise<GeoPermissionMutationResult> {
    return this.permissions.revoke(req.userContext.userId, dto);
  }

  @Get()
  async list(
    @Query() query: ListPermissionsQueryDto,
  ): Promise<{ items: GeoProductAccessRow[] } | { userId: string; items: GeoUserAccessItem[] }> {
    if (query.userId) {
      return this.permissions.listByUser(query.userId);
    }
    return this.permissions.listByProduct(query.productId);
  }

  @Post('copy')
  async copy(
    @Req() req: Request,
    @Body() dto: CopyPermissionsDto,
  ): Promise<GeoPermissionMutationResult> {
    return this.permissions.copyPermissions(req.userContext.userId, dto);
  }

  @Post('bulk-upgrade')
  async bulkUpgrade(
    @Req() req: Request,
    @Body() dto: BulkUpgradeDto,
  ): Promise<GeoPermissionMutationResult> {
    return this.permissions.bulkUpgrade(req.userContext.userId, dto);
  }

  @Post('remove-user')
  async removeUser(
    @Req() req: Request,
    @Body() dto: RemoveUserDto,
  ): Promise<GeoPermissionMutationResult> {
    return this.permissions.removeUser(req.userContext.userId, dto.userId);
  }

  @Get('changes')
  async changes(
    @Query() query: ListChangesQueryDto,
  ): Promise<{ items: GeoPermissionChange[] }> {
    const parsed = Number(query.limit ?? '50');
    const limit = Number.isFinite(parsed) ? Math.min(Math.max(Math.trunc(parsed), 1), 200) : 50;
    return this.permissions.listChanges(limit);
  }

  /** 幂等迁移旧 viewers/editors 名单（可重跑，已有授权不覆盖） */
  @Post('migrate')
  async migrate(@Req() req: Request): Promise<GeoPermissionMigrateResult> {
    return this.permissions.migrateFromLegacy(req.userContext.userId);
  }

  /** 《GEO权限名单》飞书文档当前正文 */
  @Get('roster')
  async getRoster(): Promise<GeoPermissionRosterDoc> {
    return this.permissionRoster.getDoc();
  }

  /** 整篇替换《GEO权限名单》飞书文档正文 */
  @Put('roster')
  async saveRoster(
    @Body() dto: SavePermissionRosterDto,
  ): Promise<GeoPermissionRosterSaveResult> {
    return this.permissionRoster.saveDoc(dto.content);
  }

  /** 按当前授权表生成名单草稿 */
  @Get('roster/generated')
  async generateRoster(@Req() req: Request): Promise<GeoPermissionRosterDraft> {
    return this.permissionRoster.generateDraft(req.userContext?.appId ?? '');
  }
}
