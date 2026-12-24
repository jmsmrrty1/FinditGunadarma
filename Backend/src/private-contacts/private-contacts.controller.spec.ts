import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { PrivateContactsController } from './private-contacts.controller.js';
import { PrivateContactsService } from './private-contacts.service.js';

describe('PrivateContactsController', () => {
  let controller: PrivateContactsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PrivateContactsController],
      providers: [
        {
          provide: PrivateContactsService,
          useValue: {
            create: vi.fn(),
            findByOne: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
          },
        },
        {
          provide: AuthService,
          useValue: { verifyAccessToken: vi.fn() },
        },
      ],
    }).compile();

    controller = module.get<PrivateContactsController>(
      PrivateContactsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
