import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import { Categories } from '../entities/categories.entity.js';
import { Locations } from '../entities/locations.entity.js';
import { LostAndFoundStatus, Reports } from '../entities/reports.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { hashPassword } from '../utills/password.utills.js';
import { ReportsService } from './reports.service.js';

describe('ReportsService', () => {
  let service: ReportsService;

  const mockKategoriRepo = {
    findOne: vi.fn(),
  };

  const mockLokasiRepo = {
    findOne: vi.fn(),
  };

  const mockQueryBuilder = {
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(null),
  };

  const mockLaporanRepo = {
    createQueryBuilder: vi.fn(() => mockQueryBuilder),
    create: vi.fn((data) => data),
    save: vi.fn(async (data) => ({
      ...data,
      status: data.status ?? LostAndFoundStatus.PENDING,
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    findOne: vi.fn(),
    findAndCount: vi.fn(),
    count: vi.fn(),
    find: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };

  const mockUploadsService = {
    saveImage: vi.fn(),
    remove: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: getRepositoryToken(Categories), useValue: mockKategoriRepo },
        { provide: getRepositoryToken(Locations), useValue: mockLokasiRepo },
        { provide: getRepositoryToken(Reports), useValue: mockLaporanRepo },
        { provide: UploadsService, useValue: mockUploadsService },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('create() harus menghasilkan manage_code, menyimpan hash, dan tidak mengembalikan manage_code_hash', async () => {
    mockKategoriRepo.findOne.mockResolvedValue({ id: 1, name: 'Elektronik' });
    mockLokasiRepo.findOne.mockResolvedValue({ id: 1, name: 'Kampus D' });

    const res = await service.create({
      report_type: 'lost',
      item_name: 'Laptop',
      description_public: 'Hilang di lab',
      categoryId: 1,
      locationId: 1,
      event_date: '2026-11-27',
    });

    expect(res.status).toBe(201);
    expect(res.data.manage_code).toBeDefined();
    expect(typeof res.data.manage_code).toBe('string');
    expect(res.data.manage_code.length).toBeGreaterThanOrEqual(16);
    expect((res.data as Record<string, unknown>).manage_code_hash).toBeUndefined();

    const savedArg = mockLaporanRepo.save.mock.calls[0][0] as Reports;
    expect(savedArg.manage_code_hash).toBeDefined();
    expect(savedArg.manage_code_hash).not.toBe(res.data.manage_code);
    expect(savedArg.manage_code_hash?.startsWith('scrypt$')).toBe(true);
  });

  it('update() harus menolak jika manage_code salah', async () => {
    const validHash = await hashPassword('kode-benar-123');
    mockLaporanRepo.findOne.mockResolvedValueOnce({ manage_code_hash: validHash });

    await expect(
      service.update('FIND-26001', {
        manage_code: 'kode-salah',
        item_name: 'Laptop Baru',
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockLaporanRepo.save).not.toHaveBeenCalled();
  });

  it('update() harus berhasil jika manage_code benar', async () => {
    const validHash = await hashPassword('kode-benar-123');
    mockLaporanRepo.findOne
      .mockResolvedValueOnce({ manage_code_hash: validHash })
      .mockResolvedValueOnce({
        id: 'FIND-26001',
        item_name: 'Laptop',
        photo_url_optional: null,
      });

    const res = await service.update('FIND-26001', {
      manage_code: 'kode-benar-123',
      item_name: 'Laptop Diperbarui',
    });

    expect(res.status).toBe(200);
    expect(mockLaporanRepo.save).toHaveBeenCalledTimes(1);
    expect(res.data.item_name).toBe('Laptop Diperbarui');
  });

  it('delete() harus menolak jika manage_code salah', async () => {
    const validHash = await hashPassword('kode-benar-123');
    mockLaporanRepo.findOne.mockResolvedValueOnce({ manage_code_hash: validHash });

    await expect(service.delete('FIND-26001', 'kode-salah')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(mockLaporanRepo.delete).not.toHaveBeenCalled();
  });

  it('delete() harus berhasil jika manage_code benar', async () => {
    const validHash = await hashPassword('kode-benar-123');
    mockLaporanRepo.findOne
      .mockResolvedValueOnce({ manage_code_hash: validHash })
      .mockResolvedValueOnce({
        id: 'FIND-26001',
        item_name: 'Laptop',
      });

    const res = await service.delete('FIND-26001', 'kode-benar-123');

    expect(res.status).toBe(200);
    expect(mockLaporanRepo.delete).toHaveBeenCalledWith({ id: 'FIND-26001' });
  });

  it('getPublicStats, withdraw, dan archiveExpired (30 hari) bekerja sesuai lifecycle', async () => {
    mockLaporanRepo.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(4);
    const stats = await service.getPublicStats();
    expect(stats.data).toEqual({ hilang: 2, temu: 3, selesai: 1, diarsipkan: 4, archiveDays: 30 });

    const validHash = await hashPassword('kode-benar-123');
    mockLaporanRepo.findOne
      .mockResolvedValueOnce({ id: 'FIND-26001', manage_code_hash: validHash })
      .mockResolvedValueOnce({ id: 'FIND-26001', status: LostAndFoundStatus.FOUND });
    const wd = await service.withdraw('FIND-26001', 'kode-benar-123');
    expect(wd.data.status).toBe(LostAndFoundStatus.ARCHIVED);

    mockLaporanRepo.update.mockResolvedValueOnce({ affected: 2 });
    const arch = await service.archiveExpired();
    expect(arch.data).toEqual({ archivedCount: 2, archiveDays: 30 });
  });
});
