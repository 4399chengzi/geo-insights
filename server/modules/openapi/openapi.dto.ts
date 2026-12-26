import { IsOptional, IsString, Matches } from 'class-validator';

export class OpenApiQuestionsQueryDto {
  @IsString()
  category!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  start?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  end?: string;

  @IsOptional()
  @IsString()
  platform?: string;

  @IsOptional()
  @IsString()
  productId?: string;
}
