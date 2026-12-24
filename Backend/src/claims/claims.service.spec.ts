import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DtoClaims } from '../dto/claims.dto.js';
import { Claims } from '../entities/claims.entity.js';
import { Reports } from '../entities/reports.entity.js';
import { ClaimsService } from './claims.service.js';

describe('ClaimsService', () => {
  let service: ClaimsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClaimsService,
        {
          provide: getRepositoryToken(Claims),
          useValue: {
            create: vi.fn(),
            save: vi.fn(),
            findAndCount: vi.fn(),
            findOne: vi.fn(),
          },
        },
        {
          provide: getRepositoryToken(Reports),
          useValue: {
            findOne: vi.fn(),
          },
        },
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
});
