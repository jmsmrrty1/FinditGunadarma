import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { ClaimProof } from '../entities/claim-proof.entity.js';
import { ReportPhoto } from '../entities/report-photo.entity.js';
import { ImageUploadExceptionFilter, MAX_IMAGE_BYTES } from '../utills/image.utills.js';
import { UploadsService } from './uploads.service.js';

describe('UploadsService', () => {
  let service: UploadsService;
  const validPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsService,
        {
          provide: getRepositoryToken(ReportPhoto),
          useValue: {
            query: vi.fn().mockResolvedValue(undefined),
            create: vi.fn((x) => x),
            save: vi.fn(async (x) => x),
            findOne: vi.fn(),
            delete: vi.fn(),
          },
        },
        {
          provide: getRepositoryToken(ClaimProof),
          useValue: {
            query: vi.fn().mockResolvedValue(undefined),
            create: vi.fn((x) => x),
            save: vi.fn(async (x) => x),
            findOne: vi.fn(),
            delete: vi.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UploadsService>(UploadsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('menerima foto PNG tepat pada batas 3 MB', async () => {
    const buf = Buffer.concat([validPngHeader, Buffer.alloc(MAX_IMAGE_BYTES - validPngHeader.length)]);
    const res = await service.saveImage({ buffer: buf, size: MAX_IMAGE_BYTES });
    expect(res.mime).toBe('image/png');
    expect(res.path).toMatch(/^\/uploads\/reports\/.+\.png$/);
  });

  it('menolak foto di atas batas 3 MB', async () => {
    const buf = Buffer.concat([validPngHeader, Buffer.alloc(MAX_IMAGE_BYTES + 1 - validPngHeader.length)]);
    await expect(
      service.saveImage({ buffer: buf, size: MAX_IMAGE_BYTES + 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('menolak file kosong atau rusak (non-image magic bytes)', async () => {
    await expect(
      service.saveImage({ buffer: Buffer.alloc(0), size: 0 }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.saveImage({ buffer: Buffer.from('not-an-image'), size: 12 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('menyimpan foto bukti klaim ke tabel privat claim_proofs (<= 3 MB)', async () => {
    const buf = Buffer.concat([validPngHeader, Buffer.alloc(100)]);
    const res = await service.saveClaimProof({ buffer: buf, size: buf.length });
    expect(res.mime).toBe('image/png');
    expect(res.filename).toMatch(/\.png$/);
  });

  it('ImageUploadExceptionFilter mengembalikan pesan 413 Bahasa Indonesia 3 MB', () => {
    const filter = new ImageUploadExceptionFilter();
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) } as any;
    filter.catch(new PayloadTooLargeException('File too large'), host);
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Ukuran foto maksimal 3 MB.' }));
  });
});
