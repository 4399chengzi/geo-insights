import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CitationStatsQueryDto {
  @IsString()
  @MaxLength(64)
  category!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'start 需为 YYYY-MM-DD 格式' })
  start!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'end 需为 YYYY-MM-DD 格式' })
  end!: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  platform?: string;
}
