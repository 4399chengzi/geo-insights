import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsObject, IsOptional, IsString, Length, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { GeoOnboardRecognizeProductRow } from '@shared/api.interface';

export class GeoOnboardPreviewDto {
  @IsString()
  @Length(1, 80)
  templateProduct!: string;

  @IsString()
  @Length(1, 80)
  mainProduct!: string;

  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Length(1, 80, { each: true })
  competitors!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @Length(1, 36, { each: true })
  promptIds!: string[];

  @IsString()
  @Length(1, 80)
  planName!: string;
}

export class GeoOnboardExecuteDto {
  @IsString()
  @Length(10, 64)
  token!: string;
}

export class GeoOnboardOptionsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  promptLimit?: number;
}

export class GeoOnboardRecognizeProductRowDto implements GeoOnboardRecognizeProductRow {
  @IsOptional()
  @IsString()
  @Length(0, 120)
  company?: string;

  @IsOptional()
  @IsString()
  @Length(0, 20)
  companyType?: string;

  @IsOptional()
  @IsString()
  @Length(0, 80)
  brandName?: string;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  productName?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  productAliases?: string;
}

export class GeoOnboardRecognizeDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => GeoOnboardRecognizeProductRowDto)
  productRows!: GeoOnboardRecognizeProductRowDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @IsString({ each: true })
  @Length(1, 500, { each: true })
  questions!: string[];
}
