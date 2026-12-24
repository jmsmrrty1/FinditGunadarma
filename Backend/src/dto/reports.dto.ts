import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { PaginationDto } from './pagination.dto.js';
import { Transform, Type } from 'class-transformer';
import { LostAndFoundStatus } from '../entities/reports.entity.js';
import { UPLOADED_IMAGE_PATH_REGEX } from '../utills/image.utills.js';

export enum ReportType {
  LOST = 'lost',
  PENDING = 'pending',
  FOUND = 'found',
}

export const REPORT_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'event_date',
  'item_name',
] as const;

export type ReportSortField = (typeof REPORT_SORT_FIELDS)[number];
export class DtoLaporan {
  @IsString()
  @IsIn(['lost', 'found'])
  report_type: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  item_name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description_public: string;

  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  categoryId: number;

  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  locationId: number;

  @IsDateString()
  @IsNotEmpty()
  event_date: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  event_time_optional?: string;

  @IsString()
  @IsOptional()
  @Matches(UPLOADED_IMAGE_PATH_REGEX, { message: 'photo_url harus berasal dari hasil upload' })
  photo_url_optional?: string | null;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true) 
  @IsBoolean()
  remove_photo_url_optional?: boolean;
}

export class UpdateDto extends PartialType(DtoLaporan) {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  manage_code: string;
}

export class DeleteReportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  manage_code: string;
}

export class UpdateStatusReportsDto {
  @IsIn([
    LostAndFoundStatus.LOST,
    LostAndFoundStatus.FOUND,
    LostAndFoundStatus.HANDED_OVER,
    LostAndFoundStatus.ARCHIVED,
  ])
  status: LostAndFoundStatus;
}

export class ArchiveExpiredDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ids?: string[];
}

export class ListReportsDto extends PaginationDto {
  @IsOptional()
  @IsIn(REPORT_SORT_FIELDS)
  sort_by: ReportSortField = 'createdAt';

  @IsOptional()
  @IsEnum(ReportType)
  report_type?: ReportType;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  category_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  location_id?: number;

  @IsOptional()
  @IsEnum(LostAndFoundStatus)
  status?: LostAndFoundStatus;

  @IsOptional()
  @IsDateString()
  date_from?: string;

  @IsOptional()
  @IsDateString()
  date_to?: string;
}
