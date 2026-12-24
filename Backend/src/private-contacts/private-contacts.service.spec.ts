import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { vi } from 'vitest';
import { PrivateContact } from '../entities/privateContact.entity.js';
import { Reports } from '../entities/reports.entity.js';
import { PrivateContactsService } from './private-contacts.service.js';

describe('PrivateContactsService', () => {
  let service: PrivateContactsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrivateContactsService,
        {
          provide: getRepositoryToken(PrivateContact),
          useValue: {
            create: vi.fn(),
            save: vi.fn(),
            findOne: vi.fn(),
            delete: vi.fn(),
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

    service = module.get<PrivateContactsService>(PrivateContactsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
