import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import { PrivateContact } from '../entities/privateContact.entity.js';
import { Reports } from '../entities/reports.entity.js';
import { hashPassword } from '../utills/password.utills.js';
import { PrivateContactsService } from './private-contacts.service.js';

describe('PrivateContactsService', () => {
  let service: PrivateContactsService;
  let reportFindOne: ReturnType<typeof vi.fn>;
  let contactFindOne: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    reportFindOne = vi.fn();
    contactFindOne = vi.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrivateContactsService,
        {
          provide: getRepositoryToken(PrivateContact),
          useValue: {
            create: vi.fn((x) => x),
            save: vi.fn(async (x) => ({ id: 1, ...x })),
            findOne: contactFindOne,
            delete: vi.fn(),
          },
        },
        {
          provide: getRepositoryToken(Reports),
          useValue: {
            findOne: reportFindOne,
          },
        },
      ],
    }).compile();

    service = module.get<PrivateContactsService>(PrivateContactsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('create() harus menolak jika manage_code salah', async () => {
    const hash = await hashPassword('kode-benar-123');
    reportFindOne.mockResolvedValue({ id: 'FIND-26001', manage_code_hash: hash });

    await expect(
      service.create({
        reportId: 'FIND-26001',
        manage_code: 'kode-salah',
        contact_name: 'Budi',
        contact_method: 'WhatsApp',
        contact_value: '081234567890',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
