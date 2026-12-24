import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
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
});
