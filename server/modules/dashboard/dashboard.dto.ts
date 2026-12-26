import { IsOptional, IsString, Matches } from 'class-validator';

export class DashboardQueryDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  start?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  end?: string;

  @IsOptional()
  @IsString()
  platform?: string;
}

export class DashboardAnswerQueryDto {
  @IsString()
  category!: string;
}

export class DashboardGroupQueryDto {
  @IsString()
  category!: string;

  /** 可选：单产品视图。传入时 gap/share/opportunity 按该产品口径计算 */
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  start?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  end?: string;

  @IsOptional()
  @IsString()
  platform?: string;
}
