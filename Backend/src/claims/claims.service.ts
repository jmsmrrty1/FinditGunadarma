import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsOrder, FindOptionsWhere, Like, Repository } from 'typeorm';
import { ClaimStatus, Claims } from '../entities/claims.entity.js';
import { LostAndFoundStatus, Reports } from '../entities/reports.entity.js';
import {
  DtoClaims,
  ListClaimsDto,
  UpdateClaimStatusDto,
} from '../dto/claims.dto.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { maskValue } from '../utills/mask.utills.js';
import { hashPassword, verifyPassword } from '../utills/password.utills.js';
import {
  dateRange,
  escapeLike,
  getSkip,
  toPaginated,
} from '../utills/pagination.utills.js';

@Injectable()
export class ClaimsService {
  constructor(
    @InjectRepository(Claims) private readonly repoKlaim: Repository<Claims>,
    @InjectRepository(Reports)
    private readonly repoLaporan: Repository<Reports>,
    @Optional() private readonly uploadService?: UploadsService,
  ) {}

  async create(dtoKlaim: DtoClaims, proof?: { buffer: Buffer; size: number }) {
    const { reportId, ...buatKlaim } = dtoKlaim;

    const report = await this.repoLaporan.findOne({
      where: {
        id: reportId,
      },
    });

    if (!report) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Laporan Pengguna');
    }

    if (
      report.report_type !== 'found' ||
      report.status !== LostAndFoundStatus.FOUND
    ) {
      throw new BadRequestException(
        'Klaim hanya dapat diajukan untuk laporan barang ditemukan yang masih aktif',
      );
    }

    let proofFilename: string | null = null;
    if (proof) {
      if (!this.uploadService) {
        throw new BadRequestException('Layanan upload foto bukti belum siap.');
      }
      proofFilename = (await this.uploadService.saveClaimProof(proof)).filename;
    }

    try {
      const klaimBaru = this.repoKlaim.create({
        claimant_name: buatKlaim.claimant_name,
        student_number_optional: buatKlaim.student_number_optional,
        contact_private: buatKlaim.contact_private,
        claim_details_private: buatKlaim.claim_details_private,
        proof_photo_path: proofFilename,
        report,
      });

      const createKlaim = await this.repoKlaim.save(klaimBaru);

      return {
        status: 201,
        message: 'Sukses',
        data: {
          id: createKlaim.id,
          status: createKlaim.status,
          has_proof: Boolean(createKlaim.proof_photo_path),
          createdAt: createKlaim.createdAt,
        },
      };
    } catch (err) {
      if (proofFilename && this.uploadService) {
        await this.uploadService.removeClaimProof(proofFilename);
      }
      throw err;
    }
  }

  async findAll(query: ListClaimsDto) {
    const {
      page,
      limit,
      order,
      sort_by,
      search,
      status,
      report_id,
      date_from,
      date_to,
    } = query;

    const base: FindOptionsWhere<Claims> = {};
    if (status) base.status = status as any;
    if (report_id) base.report = { id: report_id };

    const range = dateRange(date_from, date_to);
    if (range) base.createdAt = range as any;

    const where: FindOptionsWhere<Claims> = search
      ? { ...base, claimant_name: Like(`%${escapeLike(search)}%`) }
      : base;

    const orderBy = { [sort_by]: order, id: 'DESC' } as FindOptionsOrder<Claims>;

    const [rows, total] = await this.repoKlaim.findAndCount({
      where,
      relations: { report: { categories: true, locations: true } },
      select: {
        id: true,
        claimant_name: true,
        student_number_optional: true,
        contact_private: true,
        claim_details_private: true,
        proof_photo_path: true,
        rejection_reason: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
        handedOverAt: true,
        report: {
          id: true,
          item_name: true,
          report_type: true,
          status: true,
          categories: { id: true, name: true },
          locations: { id: true, campus: true, building: true, area_name: true },
        },
      },
      order: orderBy,
      skip: getSkip(page, limit),
      take: limit,
    });

    const dataKlaim = rows.map((claim) => ({
      id: claim.id,
      claimant_name: claim.claimant_name,
      student_number_optional: maskValue(claim.student_number_optional),
      contact_private: claim.contact_private,
      claim_details_private: claim.claim_details_private,
      has_proof: Boolean(claim.proof_photo_path),
      proof_url: claim.proof_photo_path
        ? `/admin/claims/proof/${claim.proof_photo_path}`
        : null,
      rejection_reason: claim.rejection_reason ?? null,
      status: claim.status,
      createdAt: claim.createdAt,
      reviewedAt: claim.reviewedAt,
      handedOverAt: claim.handedOverAt,
      report: claim.report,
    }));

    return toPaginated(dataKlaim, total, page, limit);
  }

  async findOne(id: number) {
    const klaimbyId = await this.repoKlaim.findOne({
      where: { id },
      relations: { report: { categories: true, locations: true } },
      select: {
        id: true,
        claimant_name: true,
        student_number_optional: true,
        contact_private: true,
        claim_details_private: true,
        proof_photo_path: true,
        rejection_reason: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
        handedOverAt: true,
        report: {
          id: true,
          item_name: true,
          report_type: true,
          status: true,
          categories: { id: true, name: true },
          locations: { id: true, campus: true, building: true, area_name: true },
        },
      },
    });

    if (!klaimbyId) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Klaim Pengguna');
    }

    return {
      status: 200,
      message: 'Sukses',
      data: {
        id: klaimbyId.id,
        claimant_name: klaimbyId.claimant_name,
        student_number_optional: maskValue(klaimbyId.student_number_optional),
        contact_private: klaimbyId.contact_private,
        claim_details_private: klaimbyId.claim_details_private,
        has_proof: Boolean(klaimbyId.proof_photo_path),
        proof_url: klaimbyId.proof_photo_path
          ? `/admin/claims/proof/${klaimbyId.proof_photo_path}`
          : null,
        rejection_reason: klaimbyId.rejection_reason ?? null,
        status: klaimbyId.status,
        createdAt: klaimbyId.createdAt,
        reviewedAt: klaimbyId.reviewedAt,
        handedOverAt: klaimbyId.handedOverAt,
        report: klaimbyId.report,
      },
    };
  }

  async updateStatus(id: number, updateDto: UpdateClaimStatusDto) {
    const cariID = await this.repoKlaim.findOne({
      where: { id },
    });

    if (!cariID) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Klaim Pengguna');
    }

    cariID.status = updateDto.status;
    cariID.reviewedAt = new Date();

    let handoverCode: string | undefined;
    if (updateDto.status === ClaimStatus.APPROVED) {
      handoverCode = `HO-${randomBytes(3).toString('hex').toUpperCase()}`;
      cariID.handover_code_hash = await hashPassword(handoverCode);
      cariID.rejection_reason = null;
    } else if (updateDto.status === ClaimStatus.REJECTED) {
      cariID.rejection_reason = updateDto.rejection_reason?.trim() || null;
    }

    await this.repoKlaim.save(cariID);

    return {
      status: 200,
      message: 'Sukses',
      data: {
        id: cariID.id,
        status: cariID.status,
        reviewedAt: cariID.reviewedAt,
        rejection_reason: cariID.rejection_reason,
        ...(handoverCode ? { handover_code: handoverCode } : {}),
      },
    };
  }

  async confirmHandover(id: number, handoverCode?: string) {
    const claim = await this.repoKlaim
      .createQueryBuilder('claim')
      .leftJoinAndSelect('claim.report', 'report')
      .addSelect('claim.handover_code_hash')
      .where('claim.id = :id', { id })
      .getOne();

    if (!claim) {
      throw new NotFoundException('Klaim tidak ditemukan');
    }

    if (claim.status !== ClaimStatus.APPROVED) {
      throw new BadRequestException(
        'Serah terima hanya dapat dikonfirmasi untuk klaim yang sudah disetujui',
      );
    }

    if (handoverCode && claim.handover_code_hash) {
      const ok = await verifyPassword(
        handoverCode.trim().toUpperCase(),
        claim.handover_code_hash,
      );
      if (!ok) {
        throw new UnauthorizedException('Kode serah terima tidak cocok');
      }
    }

    const now = new Date();
    claim.status = ClaimStatus.HANDED_OVER;
    claim.handedOverAt = now;
    await this.repoKlaim.save(claim);

    if (claim.report) {
      claim.report.status = LostAndFoundStatus.HANDED_OVER;
      claim.report.handedOverAt = now;
      await this.repoLaporan.save(claim.report);
    }

    return {
      status: 200,
      message: 'Serah terima dikonfirmasi',
      data: {
        claim_id: claim.id,
        claim_status: claim.status,
        handed_over_at: now,
        report_id: claim.report?.id ?? null,
        report_status: claim.report?.status ?? null,
      },
    };
  }
}
