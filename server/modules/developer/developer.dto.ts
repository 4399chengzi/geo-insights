import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class SaveGeoDevDbConfigDto {
  @IsString()
  @Length(1, 255)
  host!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @IsString()
  @Length(1, 128)
  user!: string;

  @IsString()
  @Length(1, 128)
  database!: string;

  @IsOptional()
  @IsString()
  @Length(0, 256)
  password?: string;
}

export class SaveGeoDevAdvancedConfigDto {
  @IsBoolean()
  autoRun!: boolean;

  @IsBoolean()
  useCache!: boolean;
}


