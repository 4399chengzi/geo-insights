import { IsIn, IsString, Length } from 'class-validator';
import { GEO_REPORT_CATEGORIES } from '@shared/api.interface';
import type { SaveNextPlanRequest } from '@shared/api.interface';

export class SaveNextPlanDto implements SaveNextPlanRequest {
  @IsString()
  @IsIn(GEO_REPORT_CATEGORIES)
  category!: string;

  @IsString()
  @Length(1, 5000)
  content!: string;
}
