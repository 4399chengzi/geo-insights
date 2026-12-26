import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class GeoWindowQueryDto {
  @IsString()
  productName!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  start?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  end?: string;
}

export class SaveGeoGeneratedReportDto {
  @IsString()
  productName!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  windowStart!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  windowEnd!: string;

  @IsString()
  @Length(100, 300000)
  html!: string;

  @IsString()
  model!: string;
}
