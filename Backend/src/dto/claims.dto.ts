import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationDto } from './pagination.dto.js';
import { ClaimStatus } from '../entities/claims.entity.js';

export enum ClaimStatusFilter {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  HANDED_OVER = 'handed_over',
}

export const CLAIM_SORT_FIELDS = [
  'createdAt',
  'reviewedAt',
  'claimant_name',
] as const;

export const REPORT_ID_REGEX = /^(FIND|LOST)-\d{5,}$/;

export type ClaimSortField = (typeof CLAIM_SORT_FIELDS)[number];

export class DtoClaims {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(REPORT_ID_REGEX, {
    message: 'Format reportId tidak valid, contoh: FIND-26001',
  })
  reportId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  claimant_name: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  student_number_optional?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  contact_private: string;

  @IsString()
  @IsNotEmpty({ message: 'Ciri khusus barang wajib diisi.' })
  @MinLength(20, { message: 'Ciri khusus barang minimal 20 karakter.' })
  @MaxLength(1000, { message: 'Ciri khusus barang maksimal 1000 karakter.' })
  claim_details_private: string;
}

export class UpdateClaimStatusDto {
  @IsIn([ClaimStatus.APPROVED, ClaimStatus.REJECTED])
  status: ClaimStatus;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  rejection_reason?: string;
}

export class ConfirmHandoverDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  handover_code?: string;
}

export class ListClaimsDto extends PaginationDto {
  @IsOptional()
  @IsIn(CLAIM_SORT_FIELDS)
  sort_by: ClaimSortField = 'createdAt';

  @IsOptional()
  @IsEnum(ClaimStatusFilter)
  status?: ClaimStatusFilter;

  // Jika ID Anda UUID, ganti dengan: @IsUUID() report_id?: string;
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(REPORT_ID_REGEX, {
    message: 'Format report_id tidak valid, contoh: FIND-26001',
  })
  report_id?: string;

  @IsOptional()
  @IsDateString()
  date_from?: string;

  @IsOptional()
  @IsDateString()
  date_to?: string;
}
