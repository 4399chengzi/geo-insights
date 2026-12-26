import { IsArray, IsIn, IsOptional, IsString, Matches } from 'class-validator';
import {
  GEO_REPORT_CATEGORIES,
  type GeoBatchReanalyzeRequest,
} from '@shared/api.interface';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

export class BatchReanalyzeDto implements GeoBatchReanalyzeRequest {
  @IsArray()
  @IsString({ each: true })
  @IsIn(GEO_REPORT_CATEGORIES as readonly string[], { each: true })
  categories!: string[];

  @IsOptional()
  @Matches(DATE_PATTERN)
  startDate?: string;

  @IsOptional()
  @Matches(DATE_PATTERN)
  endDate?: string;
}
