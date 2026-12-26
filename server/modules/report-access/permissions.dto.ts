import { IsArray, IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import {
  GEO_PERMISSION_CHANGE_ACTIONS,
  PERMISSION_ACCESS_LEVELS,
  PERMISSION_SCOPES,
  type GeoPermissionBulkUpgradeRequest,
  type GeoPermissionChangeAction,
  type GeoPermissionCopyRequest,
  type GeoPermissionGrantRequest,
  type GeoPermissionRevokeRequest,
  type GeoPermissionRosterSaveRequest,
} from '@shared/api.interface';

export class GrantPermissionDto implements GeoPermissionGrantRequest {
  @IsString()
  userId!: string;

  @IsIn(PERMISSION_SCOPES)
  scope!: 'PRODUCT' | 'ALL_PRODUCTS';

  @ValidateIf((o: GrantPermissionDto) => o.scope === 'PRODUCT')
  @IsString()
  productId!: string | null;

  @IsIn(PERMISSION_ACCESS_LEVELS)
  accessLevel!: 'VIEW' | 'EDIT_ANALYZE';
}

export class RevokePermissionDto implements GeoPermissionRevokeRequest {
  @IsString()
  userId!: string;

  @IsIn(PERMISSION_SCOPES)
  scope!: 'PRODUCT' | 'ALL_PRODUCTS';

  @IsOptional()
  @ValidateIf((o: RevokePermissionDto) => o.scope === 'PRODUCT')
  @IsString()
  productId?: string | null;
}

export class ListPermissionsQueryDto {
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  userId?: string;
}

export class ListChangesQueryDto {
  @IsOptional()
  @IsString()
  limit?: string;
}

export class CopyPermissionsDto implements GeoPermissionCopyRequest {
  @IsString()
  fromProduct!: string;

  @IsArray()
  @IsString({ each: true })
  toProducts!: string[];
}

export class BulkUpgradeDto implements GeoPermissionBulkUpgradeRequest {
  @IsArray()
  @IsString({ each: true })
  userIds!: string[];

  @IsIn(PERMISSION_SCOPES)
  scope!: 'PRODUCT' | 'ALL_PRODUCTS';

  @IsOptional()
  @ValidateIf((o: BulkUpgradeDto) => o.scope === 'PRODUCT')
  @IsString()
  productId?: string | null;
}

export class RemoveUserDto {
  @IsString()
  userId!: string;
}

export class MigrateLegacyDto {
  @IsOptional()
  @IsIn(GEO_PERMISSION_CHANGE_ACTIONS as readonly string[])
  actor?: GeoPermissionChangeAction;
}

export class SavePermissionRosterDto implements GeoPermissionRosterSaveRequest {
  @IsString()
  @MaxLength(20000)
  content!: string;
}
