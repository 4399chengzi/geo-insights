import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type { GeoAnalyzeRequest } from '@shared/api.interface';

export class AnalyzeRequestDto implements GeoAnalyzeRequest {
  @IsString()
  @IsNotEmpty()
  category!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  month!: string;

  @IsBoolean()
  force!: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600000)
  manualHtml?: string;
}

export class AnalyzeQueryDto {
  @IsString()
  @IsNotEmpty()
  category!: string;

  /** 缺省时返回该产品最近生成的报告 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  month?: string;

  /** 分析窗口，优先于 month 定位报告行 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;
}

export class AnalyzeReportQueryDto {
  @IsString()
  @IsNotEmpty()
  category!: string;

  /** 缺省时返回该产品最近生成的报告 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  month?: string;

  /** 分析窗口，优先于 month 定位报告行 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;
}

/** 两个日期参数组成分析窗口 */
export const toWindow = (
  start?: string,
  end?: string,
): { start: string; end: string } | undefined =>
  start && end ? { start, end } : undefined;
