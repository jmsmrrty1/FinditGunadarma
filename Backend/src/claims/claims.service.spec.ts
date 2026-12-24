import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DtoClaims } from '../dto/claims.dto.js';
import { ClaimStatus, Claims } from '../entities/claims.entity.js';
import { LostAndFoundStatus, Reports } from '../entities/reports.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { ClaimsService } from './claims.service.js';

describe('ClaimsService', () => {
  let service: ClaimsService;
  const mockClaimsRepo = {
    create: vi.fn((x) => x),
    save: vi.fn(async (x) => ({ id: 1, createdAt: new Date(), ...x })),
    findAndCount: vi.fn(),
    findOne: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const mockReportsRepo = {
    findOne: vi.fn(),
    save: vi.fn(async (x) => x),
  };
  const mockUploadsService = {
    saveClaimProof: vi.fn(),
    removeClaimProof: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClaimsService,
        { provide: getRepositoryToken(Claims), useValue: mockClaimsRepo },
        { provide: getRepositoryToken(Reports), useValue: mockReportsRepo },
        { provide: UploadsService, useValue: mockUploadsService },
      ],
    }).compile();

    service = module.get<ClaimsService>(ClaimsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('DtoClaims batas panjang claim_details_private (20-1000)', () => {
    const makeDto = (details: string) =>
      plainToInstance(DtoClaims, {
        reportId: 'FIND-26002',
        claimant_name: 'Mahasiswa Uji',
        contact_private: 'WhatsApp: 081234567890',
        claim_details_private: details,
      });

    it('menolak 19 karakter (tepat di bawah minimum)', async () => {
      const errs = await validate(makeDto('a'.repeat(19)));
      expect(errs.some((e) => e.property === 'claim_details_private')).toBe(true);
    });

    it('menerima 20 karakter (tepat pada minimum)', async () => {
      const errs = await validate(makeDto('a'.repeat(20)));
      expect(errs).toHaveLength(0);
    });

    it('menerima 1000 karakter (tepat pada maksimum)', async () => {
      const errs = await validate(makeDto('a'.repeat(1000)));
      expect(errs).toHaveLength(0);
    });

    it('menolak 1001 karakter (satu karakter di atas maksimum)', async () => {
      const errs = await validate(makeDto('a'.repeat(1001)));
      expect(errs.some((e) => e.property === 'claim_details_private')).toBe(true);
    });
  });

  it('create() menyimpan foto bukti privat dan menolak laporan handed_over/archived', async () => {
    mockReportsRepo.findOne.mockResolvedValueOnce({
      id: 'FIND-26002',
      report_type: 'found',
      status: LostAndFoundStatus.FOUND,
    });
    mockUploadsService.saveClaimProof.mockResolvedValueOnce({
      filename: 'proof-1.png',
      mime: 'image/png',
      size: 120,
    });

    const res = await service.create(
      {
        reportId: 'FIND-26002',
        claimant_name: 'Mahasiswa Uji',
        contact_private: 'WhatsApp: 081234567890',
        claim_details_private: 'Ada stiker di dalam dompet biru milik saya.',
      },
      { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]), size: 4 },
    );

    expect(res.status).toBe(201);
    expect(res.data.has_proof).toBe(true);
    expect(mockUploadsService.saveClaimProof).toHaveBeenCalledTimes(1);

    mockReportsRepo.findOne.mockResolvedValueOnce({
      id: 'FIND-26003',
      report_type: 'found',
      status: LostAndFoundStatus.HANDED_OVER,
    });
    await expect(
      service.create({
        reportId: 'FIND-26003',
        claimant_name: 'Mahasiswa Uji',
        contact_private: 'WhatsApp: 081234567890',
        claim_details_private: 'Ciri khusus lengkap lebih dari dua puluh huruf.',
      }),
    ).rejects.toThrow();
  });

  it('updateStatus(approved) membuat handover_code & confirmHandover menandai claim & report handed_over', async () => {
    const claimEntity: any = {
      id: 7,
      status: ClaimStatus.PENDING,
      handover_code_hash: null,
      report: { id: 'FIND-26002', status: LostAndFoundStatus.FOUND },
    };
    mockClaimsRepo.findOne.mockResolvedValueOnce(claimEntity);
    const approved = await service.updateStatus(7, { status: ClaimStatus.APPROVED });
    expect(approved.data.handover_code).toMatch(/^HO-[0-9A-F]{6}$/);
    expect(claimEntity.handover_code_hash?.startsWith('scrypt$')).toBe(true);

    mockClaimsRepo.createQueryBuilder.mockReturnValueOnce({
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(claimEntity),
    });

    const hand = await service.confirmHandover(7, approved.data.handover_code);
    expect(hand.data.claim_status).toBe(ClaimStatus.HANDED_OVER);
    expect(hand.data.report_status).toBe(LostAndFoundStatus.HANDED_OVER);
  });

  it('findAll() memuat relasi categories dan locations milik report agar lokasi & kategori tampil di admin klaim', async () => {
    mockClaimsRepo.findAndCount.mockResolvedValueOnce([
      [
        {
          id: 1,
          claimant_name: 'Zahra',
          student_number_optional: '51422630',
          contact_private: 'WhatsApp: 081234567890',
          claim_details_private: 'Ciri khusus lengkap lebih dari dua puluh huruf.',
          proof_photo_path: null,
          rejection_reason: null,
          status: ClaimStatus.PENDING,
          createdAt: new Date(),
          reviewedAt: null,
          handedOverAt: null,
          report: {
            id: 'FIND-26002',
            item_name: 'Dompet warna biru',
            report_type: 'found',
            status: LostAndFoundStatus.FOUND,
            categories: { id: 1, name: 'Dompet' },
            locations: { id: 15, campus: 'Kampus E', building: 'Ilong', area_name: 'Area Umum' },
          },
        },
      ],
      1,
    ]);

    const res = await service.findAll({ page: 1, limit: 20, order: 'DESC', sort_by: 'createdAt' } as any);
    expect(mockClaimsRepo.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: { report: { categories: true, locations: true } },
      }),
    );
    expect(res.data[0].report.categories?.name).toBe('Dompet');
    expect(res.data[0].report.locations).toMatchObject({ campus: 'Kampus E', building: 'Ilong' });
  });
});
